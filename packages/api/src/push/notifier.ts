import type { CompanySource } from "../company/installations";
import { createHash, randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import {
  notificationBot,
  notificationDevice,
  notificationDeviceBot,
  notificationRoutine,
  notificationSetting,
  pushKey,
} from "@novogent/db/schema/notifications";

import { and, asc, eq, inArray } from "drizzle-orm";

import { watchHermes, type Moment } from "../live/watch";
import {
  inQuietHours,
  levelHears,
  levelOf,
  type BotChoices,
  type BotNotifyLevel,
  type NoteFact,
  type NoteLanguage,
  type NotificationsOverview,
  type PresenceInput,
  type QuietHours,
} from "../schemas/notifications";
import { PresenceBoard } from "./presence";
import {
  generateVapidKeys,
  isPublicHost,
  isPushKey,
  isVapidPair,
  sendWebPush,
  type PushOptions,
  type PushResult,
  type VapidKeys,
  type WebPushSubscription,
} from "./web-push";

/** A note in a device's language, with its answer buttons; null when there is nothing to say. */
export type ComposeNote = (
  fact: NoteFact,
  language: NoteLanguage,
  options: { hideContent: boolean },
) => { title: string; body: string; actions?: { id: string; label: string }[] } | null;

/** A device as it is stored, for a transport to deliver to. */
export interface StoredDevice {
  id: string;
  userId: string;
  transport: "web-push";
  endpoint: string;
  p256dh: string | null;
  auth: string | null;
  language: NoteLanguage;
  enabled: boolean;
}

/** Delivers one payload to one device; each transport (Web Push today) is one of these. */
export type Deliver = (
  device: StoredDevice,
  payload: string,
  options: PushOptions,
) => Promise<PushResult>;

export interface NotifierOptions {
  db: Database;
  hermes: CompanySource["hermes"];
  installations?: CompanySource["installations"];
  compose: ComposeNote;
  /** The contact push services may reach the installation at: its https address or a mailto. */
  subject: string;
  /** Development only: push addresses on this machine, for a local stand-in push service. */
  allowLoopback?: boolean;
  log?: (line: string) => void;
  now?: () => number;
  /** Replaces the Web Push transport (tests deliver to a local push service through the real one). */
  deliver?: Deliver;
  /** Replaces the watcher on the company's Hermes. */
  watch?: (tell: (moment: Moment) => void) => Promise<{ stop(): void }>;
}

/** A refusal the API turns into its own error code. */
export class NotificationsError extends Error {
  override name = "NotificationsError";
  constructor(readonly code: "BAD_SUBSCRIPTION" | "NOT_FOUND") {
    super(code);
  }
}

/** More devices than a person signs up; past it the one signed up longest ago makes room. */
export const MAX_DEVICES = 24;
/** A question is worth an hour to a phone that is away; a finished reply or a decision, a day. */
const TTL_S = { ask: 60 * 60, note: 24 * 60 * 60 };
const SWEEP_MS = 15_000;
const KEY_ROW = "vapid";

/** A question told and not yet answered: per person, which devices heard it, and whether all did. */
interface OpenAsk {
  fact: NoteFact;
  heard: Map<string, { told: Set<string>; everyone: boolean }>;
}

/** A note told only where the person was, away from the app, for the other devices once they leave. */
interface Held {
  fact: NoteFact;
  told: Set<string>;
  at: number;
}

/** A note nobody heard because these tabs showed its chat, until one of them is heard from again. */
interface Hidden {
  fact: NoteFact;
  tabs: string[];
  at: number;
}

const deviceIdOf = (endpoint: string) =>
  createHash("sha256").update(endpoint).digest("base64url").slice(0, 22);

/**
 * A push address the server may post to: an https push service by name. A literal IP, a bare or
 * private-looking host name and credentials in the address are refused, so a signed-in account
 * cannot point the server at a machine inside the network. Development also takes this machine.
 */
export function pushAddressAllowed(endpoint: string, allowLoopback: boolean): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  const loopback = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  if (loopback) return allowLoopback && (url.protocol === "https:" || url.protocol === "http:");
  return url.protocol === "https:" && isPublicHost(host);
}

/**
 * One tag per Bot Chat, so a newer note about it replaces the older one on a device; a decision,
 * a review or a takeover request keeps its own until it is answered, and a budget's stop replaces
 * its warning.
 */
const tagOf = (fact: NoteFact) => {
  switch (fact.kind) {
    case "routine":
    case "routineFailed":
      return `novogent-routine-${fact.botId}-${fact.routineId}`;
    case "decision":
    case "takeover":
    case "review":
      return `novogent-decision-${fact.decisionId}`;
    case "budget":
      return `novogent-budget-${fact.team ? `team-${fact.team}` : fact.botId || "company"}`;
    case "card":
      return `novogent-card-${fact.cardId}`;
    default:
      return `novogent-bot-${fact.botId}`;
  }
};

/**
 * The chat whose screen shows the note's news, so a person looking at it hears nothing more; a
 * budget's news and a card show in no chat, so they are told even to the person in that Bot's chat.
 */
const shownIn = (fact: NoteFact) =>
  fact.kind === "budget" || fact.kind === "card" ? "" : fact.botId;

/** Where opening the note goes: the page of what it is about, a reply's own place in its chat. */
const hrefOf = (fact: NoteFact) => {
  switch (fact.kind) {
    case "reply":
      return fact.rowId === undefined
        ? `/bots/${encodeURIComponent(fact.botId)}`
        : `/bots/${encodeURIComponent(fact.botId)}?row=${fact.rowId}`;
    case "routine":
    case "routineFailed":
      return `/bots/${encodeURIComponent(fact.botId)}/routines/${encodeURIComponent(fact.routineId)}`;
    case "decision":
    case "review":
    case "takeover":
      return `/company/decisions/${encodeURIComponent(fact.decisionId)}`;
    case "budget":
      return "/company/budget";
    case "card":
      return "/company";
    default:
      return `/bots/${encodeURIComponent(fact.botId)}`;
  }
};

/**
 * Notifications from the server, so they reach a person whose tabs are all closed: the watcher
 * notices what the Bots do, and this tells the right devices of every person who wants to hear
 * about that Bot. Devices, choices and the push key pair are stored; presence, the questions still
 * open and the notes held for later live in memory.
 */
export class Notifier {
  private readonly presence: PresenceBoard;
  private readonly now: () => number;
  private readonly deliver: Deliver;
  private readonly asks = new Map<string, OpenAsk>();
  private readonly held = new Map<string, Map<string, Held>>();
  private readonly hidden = new Map<string, Map<string, Hidden>>();
  private readonly wasHere = new Map<string, boolean>();
  private keys: Promise<VapidKeys> | null = null;
  private watcher: { stop(): void } | null = null;
  private starting: Promise<void> | null = null;
  private queue: Promise<void> = Promise.resolve();
  private readonly sweep: ReturnType<typeof setInterval>;
  private stopped = false;

  constructor(private readonly options: NotifierOptions) {
    this.now = options.now ?? Date.now;
    this.presence = new PresenceBoard(this.now);
    this.deliver =
      options.deliver ??
      (async (device, payload, pushOptions) => {
        if (!device.p256dh || !device.auth) return { status: 0, gone: true };
        const subscription: WebPushSubscription = {
          endpoint: device.endpoint,
          keys: { p256dh: device.p256dh, auth: device.auth },
        };
        return sendWebPush(subscription, payload, await this.vapid(), options.subject, pushOptions);
      });
    this.sweep = setInterval(() => {
      void this.settle();
      void this.reconcile();
    }, SWEEP_MS);
    this.sweep.unref?.();
  }

  /** Starts watching Hermes when some device wants telling. */
  start(): Promise<void> {
    return this.reconcile();
  }

  stop(): void {
    this.stopped = true;
    clearInterval(this.sweep);
    this.watcher?.stop();
    this.watcher = null;
  }

  /** Resolves once every note already on its way has been handed to its device. */
  idle(): Promise<void> {
    return this.queue;
  }

  // ── The person's choices ──────────────────────────────────────────────────

  async overview(userId: string, deviceId?: string): Promise<NotificationsOverview> {
    const { db } = this.options;
    const [devices, setting, bots, deviceBots, routines, keys] = await Promise.all([
      db
        .select()
        .from(notificationDevice)
        .where(eq(notificationDevice.userId, userId))
        .orderBy(asc(notificationDevice.createdAt)),
      this.settingOf(userId),
      db.select().from(notificationBot).where(eq(notificationBot.userId, userId)),
      db
        .select({
          deviceId: notificationDeviceBot.deviceId,
          botId: notificationDeviceBot.botId,
          level: notificationDeviceBot.level,
        })
        .from(notificationDeviceBot)
        .innerJoin(notificationDevice, eq(notificationDevice.id, notificationDeviceBot.deviceId))
        .where(eq(notificationDevice.userId, userId)),
      db
        .select({ botId: notificationRoutine.botId, routineId: notificationRoutine.routineId })
        .from(notificationRoutine)
        .where(eq(notificationRoutine.userId, userId)),
      this.vapid(),
    ]);
    const current = devices.find((device) => device.id === deviceId);
    return {
      publicKey: keys.publicKey,
      device: { known: Boolean(current), enabled: current?.enabled ?? false },
      devices: devices.map((device) => ({
        id: device.id,
        label: device.label,
        enabled: device.enabled,
        createdAt: device.createdAt.getTime(),
        current: device.id === deviceId,
        bots:
          device.botDefault === null
            ? null
            : {
                default: device.botDefault,
                bots: Object.fromEntries(
                  deviceBots
                    .filter((row) => row.deviceId === device.id)
                    .map((row) => [row.botId, row.level]),
                ),
              },
      })),
      hideContent: setting.hideContent,
      quietHours: setting.quietHours,
      bots: {
        default: setting.botDefault,
        bots: Object.fromEntries(bots.map((bot) => [bot.botId, bot.level])),
      },
      mutedRoutines: routines,
    };
  }

  /**
   * Signs a browser up for this person under the sign-in it calls with (`sessionId`), in place of
   * the subscription it renewed (`previous`). A device already known keeps whether it is on and
   * moves to this sign-in; the person's oldest device makes room past {@link MAX_DEVICES}.
   */
  async register(
    userId: string,
    sessionId: string,
    input: {
      subscription: WebPushSubscription;
      previous?: string;
      language: NoteLanguage;
      label: string;
    },
  ): Promise<string> {
    const { endpoint, keys } = input.subscription;
    if (
      !pushAddressAllowed(endpoint, this.options.allowLoopback ?? false) ||
      !isPushKey(keys.p256dh)
    )
      throw new NotificationsError("BAD_SUBSCRIPTION");
    const { db } = this.options;
    const id = deviceIdOf(endpoint);
    const replaced = input.previous ? deviceIdOf(input.previous) : null;
    if (replaced && replaced !== id) {
      await db
        .delete(notificationDevice)
        .where(and(eq(notificationDevice.id, replaced), eq(notificationDevice.userId, userId)));
    }
    const fields = {
      userId,
      sessionId,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      language: input.language,
      label: input.label,
    };
    await db
      .insert(notificationDevice)
      .values({ id, transport: "web-push", createdAt: new Date(this.now()), ...fields })
      .onConflictDoUpdate({ target: notificationDevice.id, set: fields });
    const devices = await db
      .select({ id: notificationDevice.id })
      .from(notificationDevice)
      .where(eq(notificationDevice.userId, userId))
      .orderBy(asc(notificationDevice.createdAt));
    const others = devices.filter((device) => device.id !== id);
    const over = others.length - (MAX_DEVICES - 1);
    if (over > 0) {
      await db.delete(notificationDevice).where(
        inArray(
          notificationDevice.id,
          others.slice(0, over).map((device) => device.id),
        ),
      );
    }
    void this.reconcile();
    return id;
  }

  async remove(userId: string, deviceId: string): Promise<void> {
    await this.options.db
      .delete(notificationDevice)
      .where(and(eq(notificationDevice.id, deviceId), eq(notificationDevice.userId, userId)));
    void this.reconcile();
  }

  /**
   * Turns one of the person's devices on or off, and gives it its own Bot choices (a copy of the
   * person's) or sends it back to following theirs.
   */
  async setDevice(
    userId: string,
    deviceId: string,
    change: { enabled?: boolean; ownBots?: boolean },
  ): Promise<void> {
    const { db } = this.options;
    if (change.ownBots === true) await this.ownChoices(userId, deviceId);
    const set = {
      ...(change.enabled === undefined ? {} : { enabled: change.enabled }),
      ...(change.ownBots === false ? { botDefault: null } : {}),
    };
    if (Object.keys(set).length === 0) return;
    await db.transaction(async (tx) => {
      const changed = await tx
        .update(notificationDevice)
        .set(set)
        .where(and(eq(notificationDevice.id, deviceId), eq(notificationDevice.userId, userId)))
        .returning({ id: notificationDevice.id });
      if (changed.length === 0) throw new NotificationsError("NOT_FOUND");
      if (change.ownBots === false)
        await tx.delete(notificationDeviceBot).where(eq(notificationDeviceBot.deviceId, deviceId));
    });
    if (change.enabled !== undefined) void this.reconcile();
  }

  /** Gives the device its own Bot choices, copied from the person's, unless it has them already. */
  private async ownChoices(userId: string, deviceId: string): Promise<void> {
    const { db } = this.options;
    const [setting, levels] = await Promise.all([
      this.settingOf(userId),
      db.select().from(notificationBot).where(eq(notificationBot.userId, userId)),
    ]);
    await db.transaction(async (tx) => {
      const [device] = await tx
        .select({ botDefault: notificationDevice.botDefault })
        .from(notificationDevice)
        .where(and(eq(notificationDevice.id, deviceId), eq(notificationDevice.userId, userId)));
      if (!device) throw new NotificationsError("NOT_FOUND");
      if (device.botDefault !== null) return;
      await tx.delete(notificationDeviceBot).where(eq(notificationDeviceBot.deviceId, deviceId));
      if (levels.length > 0)
        await tx
          .insert(notificationDeviceBot)
          .values(levels.map((row) => ({ deviceId, botId: row.botId, level: row.level })));
      await tx
        .update(notificationDevice)
        .set({ botDefault: setting.botDefault })
        .where(eq(notificationDevice.id, deviceId));
    });
  }

  async update(
    userId: string,
    change: { hideContent?: boolean; quietHours?: QuietHours | null },
  ): Promise<void> {
    const set: Partial<typeof notificationSetting.$inferInsert> = {};
    if (change.hideContent !== undefined) set.hideContent = change.hideContent;
    if (change.quietHours !== undefined) {
      set.quietStart = change.quietHours?.start ?? null;
      set.quietEnd = change.quietHours?.end ?? null;
      set.timeZone = change.quietHours?.timeZone ?? null;
    }
    if (Object.keys(set).length === 0) return;
    await this.options.db
      .insert(notificationSetting)
      .values({ userId, ...set })
      .onConflictDoUpdate({ target: notificationSetting.userId, set });
  }

  /** One Bot's level for the person, or for one device, which then keeps its own choices. */
  async setBot(
    userId: string,
    botId: string,
    level: BotNotifyLevel,
    deviceId?: string,
  ): Promise<void> {
    const { db } = this.options;
    if (deviceId === undefined) {
      await db
        .insert(notificationBot)
        .values({ userId, botId, level })
        .onConflictDoUpdate({
          target: [notificationBot.userId, notificationBot.botId],
          set: { level },
        });
      return;
    }
    await this.ownChoices(userId, deviceId);
    await db
      .insert(notificationDeviceBot)
      .values({ deviceId, botId, level })
      .onConflictDoUpdate({
        target: [notificationDeviceBot.deviceId, notificationDeviceBot.botId],
        set: { level },
      });
  }

  /** The level of every Bot not chosen for, for the person or for one device. */
  async setBotDefault(userId: string, level: BotNotifyLevel, deviceId?: string): Promise<void> {
    const { db } = this.options;
    if (deviceId === undefined) {
      await db
        .insert(notificationSetting)
        .values({ userId, botDefault: level })
        .onConflictDoUpdate({ target: notificationSetting.userId, set: { botDefault: level } });
      return;
    }
    await this.ownChoices(userId, deviceId);
    await db
      .update(notificationDevice)
      .set({ botDefault: level })
      .where(and(eq(notificationDevice.id, deviceId), eq(notificationDevice.userId, userId)));
  }

  /** Mutes or unmutes one routine's results for this person. */
  async setRoutine(
    userId: string,
    botId: string,
    routineId: string,
    muted: boolean,
  ): Promise<void> {
    const { db } = this.options;
    if (muted)
      await db
        .insert(notificationRoutine)
        .values({ userId, botId, routineId })
        .onConflictDoNothing();
    else
      await db
        .delete(notificationRoutine)
        .where(
          and(
            eq(notificationRoutine.userId, userId),
            eq(notificationRoutine.botId, botId),
            eq(notificationRoutine.routineId, routineId),
          ),
        );
  }

  // ── Where the person is ───────────────────────────────────────────────────

  presenceReport(userId: string, input: PresenceInput): void {
    if ("gone" in input) this.presence.gone(userId, input.tab, input.seq);
    // Back in the app: what came meanwhile is there to see.
    else if (this.presence.report(userId, input) && input.active) this.held.delete(userId);
    void this.settle();
  }

  /**
   * Catches up with where people are: a question held while its chat was in front goes where the
   * person is once they look away, and once they leave, the questions still open and the notes
   * held for later go to the devices that have not heard them. A device never hears one twice.
   */
  settle(): Promise<void> {
    return this.enqueue(async () => {
      const people = new Set([
        ...this.wasHere.keys(),
        ...this.presence.people(),
        ...this.hidden.keys(),
      ]);
      for (const ask of this.asks.values())
        for (const userId of ask.heard.keys()) people.add(userId);
      for (const userId of people) await this.settleOne(userId);
    });
  }

  private async settleOne(userId: string): Promise<void> {
    await this.unhide(userId);
    for (const ask of this.asks.values()) {
      const heard = ask.heard.get(userId);
      if (!heard || heard.everyone || heard.told.size > 0) continue;
      const devices = await this.hearingOf(ask.fact, userId);
      const audience = this.presence.audience(userId, ask.fact.botId, devices);
      if (!audience) continue;
      await this.send(ask.fact, userId, audience.to, true);
      for (const id of audience.to) heard.told.add(id);
      heard.everyone = audience.everyone;
    }
    const here = this.presence.isHere(userId);
    if (this.wasHere.get(userId) && !here) {
      for (const ask of this.asks.values()) {
        const heard = ask.heard.get(userId);
        if (!heard || heard.everyone) continue;
        heard.everyone = true;
        const devices = await this.hearingOf(ask.fact, userId);
        const rest = devices.filter((id) => !heard.told.has(id));
        await this.send(ask.fact, userId, rest, true);
        for (const id of rest) heard.told.add(id);
      }
      const fresh = this.now() - TTL_S.note * 1000;
      for (const held of this.held.get(userId)?.values() ?? []) {
        if (held.at <= fresh) continue;
        const devices = await this.hearingOf(held.fact, userId);
        await this.send(
          held.fact,
          userId,
          devices.filter((id) => !held.told.has(id)),
          false,
        );
      }
      this.held.delete(userId);
    }
    if (here) this.wasHere.set(userId, true);
    else this.wasHere.delete(userId);
  }

  // ── Telling ───────────────────────────────────────────────────────────────

  /** What the watcher noticed, told to everyone who wants it, where they are. */
  hear(moment: Moment): Promise<void> {
    return this.enqueue(async () => {
      if (moment.kind === "answered") {
        this.asks.delete(moment.key);
        return;
      }
      const fact = moment.fact;
      const ask = moment.kind === "ask";
      const listeners = await this.listenersOf(fact);
      const open: OpenAsk | null = ask ? { fact, heard: new Map() } : null;
      if (open && moment.kind === "ask") this.asks.set(moment.key, open);
      for (const [userId, devices] of listeners) {
        const audience = this.presence.audience(userId, shownIn(fact), devices);
        open?.heard.set(userId, {
          told: new Set(audience?.to ?? []),
          everyone: audience?.everyone ?? false,
        });
        if (!ask) {
          this.hold(userId, fact, audience);
          this.hide(userId, fact, audience);
        }
        if (audience) await this.send(fact, userId, audience.to, ask);
      }
    });
  }

  /** Kept for the devices the person is not at, while they are at one but not in the app. */
  private hold(
    userId: string,
    fact: NoteFact,
    audience: { to: string[]; everyone: boolean } | null,
  ): void {
    const mine = this.held.get(userId) ?? new Map<string, Held>();
    mine.delete(tagOf(fact));
    if (audience && !audience.everyone && !this.presence.isActive(userId)) {
      mine.set(tagOf(fact), { fact, told: new Set(audience.to), at: this.now() });
    }
    if (mine.size > 0) this.held.set(userId, mine);
    else this.held.delete(userId);
  }

  /** Kept while the tabs that showed its chat may have closed without saying goodbye. */
  private hide(
    userId: string,
    fact: NoteFact,
    audience: { to: string[]; everyone: boolean } | null,
  ): void {
    const mine = this.hidden.get(userId) ?? new Map<string, Hidden>();
    mine.delete(tagOf(fact));
    if (!audience) {
      const tabs = this.presence.viewers(userId, shownIn(fact));
      mine.set(tagOf(fact), { fact, tabs, at: this.now() });
    }
    if (mine.size > 0) this.hidden.set(userId, mine);
    else this.hidden.delete(userId);
  }

  /**
   * A tab heard from after a note it hid was open when the note came, so the person saw it there.
   * One that went quiet instead may have closed before (its goodbye lost, or the browser killed),
   * so the note goes where the person is now.
   */
  private async unhide(userId: string): Promise<void> {
    const mine = this.hidden.get(userId);
    if (!mine) return;
    const fresh = this.now() - TTL_S.note * 1000;
    for (const [tag, kept] of mine) {
      const { tabs, at } = kept;
      if (tabs.some((tab) => this.presence.spokeSince(userId, tab, at))) mine.delete(tag);
      else if (!tabs.some((tab) => this.presence.isLive(userId, tab))) {
        mine.delete(tag);
        if (kept.at <= fresh) continue;
        const devices = await this.hearingOf(kept.fact, userId);
        const audience = this.presence.audience(userId, shownIn(kept.fact), devices);
        if (!audience) continue;
        this.hold(userId, kept.fact, audience);
        await this.send(kept.fact, userId, audience.to, false);
      }
    }
    if (mine.size === 0) this.hidden.delete(userId);
  }

  private async send(fact: NoteFact, userId: string, to: string[], ask: boolean): Promise<void> {
    if (to.length === 0 || this.stopped) return;
    const { db } = this.options;
    const [devices, setting] = await Promise.all([
      db
        .select()
        .from(notificationDevice)
        .where(and(eq(notificationDevice.userId, userId), inArray(notificationDevice.id, to))),
      this.settingOf(userId),
    ]);
    const at = this.now();
    const silent = inQuietHours(setting.quietHours, at);
    await Promise.all(
      devices
        .filter((device) => device.enabled)
        .map(async (device) => {
          const text = this.options.compose(fact, device.language, {
            hideContent: setting.hideContent,
          });
          if (!text) return;
          const decision = fact.kind === "decision" ? fact.decisionId : null;
          const payload = JSON.stringify({
            title: text.title,
            body: text.body,
            tag: tagOf(fact),
            href: hrefOf(fact),
            id: randomBytes(9).toString("base64url"),
            at,
            ...(ask ? { ask: true } : {}),
            ...(silent ? { silent: true } : {}),
            // The service worker answers from a button without opening the app.
            ...(decision && text.actions?.length
              ? {
                  decision,
                  actions: text.actions.map((action) => ({
                    action: action.id,
                    title: action.label,
                  })),
                }
              : {}),
          });
          // Every note is about something the person set going: worth waking a phone for.
          const result = await this.deliver(device, payload, {
            ttl: ask && !decision ? TTL_S.ask : TTL_S.note,
            urgency: "high",
          });
          await this.afterSend(device, result);
        }),
    );
  }

  /** A device the push service says is gone, or that refuses this installation's key, is forgotten. */
  private async afterSend(device: StoredDevice, result: PushResult): Promise<void> {
    if (this.stopped) return;
    const host = new URL(device.endpoint).host;
    if (result.gone || result.status === 401 || result.status === 403) {
      // A refused signature can be this installation's subject or key rather than the device's.
      if (!result.gone) {
        this.options.log?.(
          `notifications: ${host} refused the push signature (${result.status}); the device is forgotten until its app signs up again`,
        );
      }
      await this.options.db.delete(notificationDevice).where(eq(notificationDevice.id, device.id));
      void this.reconcile();
      return;
    }
    if (result.status < 200 || result.status >= 300) {
      this.options.log?.(
        `notifications: a push to ${host} failed (${result.status || "unreachable"})`,
      );
    }
  }

  // ── Stored state ──────────────────────────────────────────────────────────

  /**
   * Each person who hears `fact`, with their devices that are on and hear it: a device with its own
   * Bot choices goes by those, any other by the person's. `userId` narrows it to one person.
   */
  private async listenersOf(fact: NoteFact, userId?: string): Promise<Map<string, string[]>> {
    const { db } = this.options;
    const routineId = fact.kind === "routine" || fact.kind === "reply" ? fact.routineId : undefined;
    const ownersOnly = fact.kind === "decision" && fact.forOwner === true;
    const [owners, devices, defaults, levels, deviceLevels, routineMuted] = await Promise.all([
      ownersOnly
        ? db.select({ id: user.id }).from(user).where(eq(user.superadmin, true))
        : Promise.resolve(null),
      db
        .select({
          id: notificationDevice.id,
          userId: notificationDevice.userId,
          botDefault: notificationDevice.botDefault,
        })
        .from(notificationDevice)
        .where(
          and(
            eq(notificationDevice.enabled, true),
            userId ? eq(notificationDevice.userId, userId) : undefined,
          ),
        ),
      db
        .select({ userId: notificationSetting.userId, level: notificationSetting.botDefault })
        .from(notificationSetting)
        .where(userId ? eq(notificationSetting.userId, userId) : undefined),
      db
        .select({ userId: notificationBot.userId, level: notificationBot.level })
        .from(notificationBot)
        .where(
          and(
            eq(notificationBot.botId, fact.botId),
            userId ? eq(notificationBot.userId, userId) : undefined,
          ),
        ),
      db
        .select({ deviceId: notificationDeviceBot.deviceId, level: notificationDeviceBot.level })
        .from(notificationDeviceBot)
        .where(eq(notificationDeviceBot.botId, fact.botId)),
      routineId
        ? db
            .select({ userId: notificationRoutine.userId })
            .from(notificationRoutine)
            .where(
              and(
                eq(notificationRoutine.botId, fact.botId),
                eq(notificationRoutine.routineId, routineId),
              ),
            )
        : Promise.resolve([]),
    ]);
    const personDefault = new Map(defaults.map((row) => [row.userId, row.level]));
    const personLevel = new Map(levels.map((row) => [row.userId, row.level]));
    const deviceLevel = new Map(deviceLevels.map((row) => [row.deviceId, row.level]));
    const muted = new Set(routineMuted.map((row) => row.userId));
    const chosen = (level: BotNotifyLevel | undefined) => (level ? { [fact.botId]: level } : {});
    const out = new Map<string, string[]>();
    const owner = owners ? new Set(owners.map((row) => row.id)) : null;
    for (const device of devices) {
      if (muted.has(device.userId)) continue;
      if (owner && !owner.has(device.userId)) continue;
      const choices: BotChoices =
        device.botDefault === null
          ? {
              default: personDefault.get(device.userId) ?? "all",
              bots: chosen(personLevel.get(device.userId)),
            }
          : { default: device.botDefault, bots: chosen(deviceLevel.get(device.id)) };
      if (!levelHears(levelOf(choices, fact.botId), fact.kind)) continue;
      out.set(device.userId, [...(out.get(device.userId) ?? []), device.id]);
    }
    return out;
  }

  /** The person's devices that are on and hear `fact`. */
  private async hearingOf(fact: NoteFact, userId: string): Promise<string[]> {
    return (await this.listenersOf(fact, userId)).get(userId) ?? [];
  }

  private async settingOf(userId: string): Promise<{
    hideContent: boolean;
    quietHours: QuietHours | null;
    botDefault: BotNotifyLevel;
  }> {
    const [row] = await this.options.db
      .select()
      .from(notificationSetting)
      .where(eq(notificationSetting.userId, userId));
    const quietHours =
      row && row.quietStart !== null && row.quietEnd !== null && row.timeZone
        ? { start: row.quietStart, end: row.quietEnd, timeZone: row.timeZone }
        : null;
    return {
      hideContent: row?.hideContent ?? false,
      quietHours,
      botDefault: row?.botDefault ?? "all",
    };
  }

  /** The installation's push key pair, made and stored on first use. */
  private vapid(): Promise<VapidKeys> {
    this.keys ??= this.readKeys().catch((error: unknown) => {
      this.keys = null;
      throw error;
    });
    return this.keys;
  }

  private async readKeys(): Promise<VapidKeys> {
    const { db } = this.options;
    const read = async () => {
      const [row] = await db.select().from(pushKey).where(eq(pushKey.id, KEY_ROW));
      return row ? { publicKey: row.publicKey, privateKey: row.privateKey } : null;
    };
    const stored = await read();
    if (stored && isVapidPair(stored)) return stored;
    const made = generateVapidKeys();
    if (stored) await db.update(pushKey).set(made).where(eq(pushKey.id, KEY_ROW));
    else
      await db
        .insert(pushKey)
        .values({ id: KEY_ROW, ...made })
        .onConflictDoNothing();
    // Two first uses at once: the pair stored first wins.
    const kept = await read();
    if (!kept) throw new Error("The push key pair could not be stored");
    return kept;
  }

  // ── Watching ──────────────────────────────────────────────────────────────

  /** Watches Hermes while some device is on, and lets go of it when none is. */
  private async reconcile(): Promise<void> {
    if (this.stopped) return;
    const [any] = await this.options.db
      .select({ id: notificationDevice.id })
      .from(notificationDevice)
      .where(eq(notificationDevice.enabled, true))
      .limit(1)
      .catch(() => []);
    if (any && !this.watcher) {
      this.starting ??= this.startWatcher().finally(() => {
        this.starting = null;
      });
      await this.starting;
    } else if (!any && this.watcher) {
      this.watcher.stop();
      this.watcher = null;
      this.asks.clear();
      this.held.clear();
      this.hidden.clear();
    }
  }

  private async startWatcher(): Promise<void> {
    const tell = (moment: Moment) => void this.hear(moment);
    try {
      const watcher = this.options.watch
        ? await this.options.watch(tell)
        : watchHermes(this.options, await this.options.hermes(), tell);
      if (this.stopped) watcher.stop();
      else this.watcher = watcher;
    } catch (error) {
      // Hermes is away: the next sweep tries again.
      this.options.log?.(`notifications: cannot watch Hermes yet (${String(error)})`);
    }
  }

  /** Runs one change at a time, so a note and a presence report never interleave. */
  private enqueue(work: () => Promise<void>): Promise<void> {
    const next = this.queue.then(work).catch((error: unknown) => {
      this.options.log?.(`notifications: ${String(error)}`);
    });
    this.queue = next;
    return next;
  }
}

const notifiers = new WeakMap<Database, Notifier>();

/** Starts the notifications of the installation that owns `options.db`, replacing earlier ones. */
export function startNotifications(options: NotifierOptions): Notifier {
  notifiers.get(options.db)?.stop();
  const notifier = new Notifier(options);
  notifiers.set(options.db, notifier);
  void notifier.start();
  return notifier;
}

/** The running notifications for this database, for the API procedures. */
export function notifierFor(db: Database): Notifier {
  const notifier = notifiers.get(db);
  if (!notifier) throw new Error("Notifications are not started for this database");
  return notifier;
}
