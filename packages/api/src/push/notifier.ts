import type { CompanySource } from "../company/installations";
import { createHash, randomUUID } from "node:crypto";

import { readConversationsWith } from "@novogent/auth/conversations";
import type { Database } from "@novogent/db";
import { openOwner } from "@novogent/auth/people";
import { session, user } from "@novogent/db/schema/auth";
import {
  notificationBot,
  notificationCallBot,
  notificationDevice,
  notificationDeviceBot,
  notificationProgress,
  notificationRoutine,
  notificationSetting,
  pushKey,
} from "@novogent/db/schema/notifications";

import { and, asc, eq, gt, inArray } from "drizzle-orm";

import { accessFor } from "../access/access";
import { hearsOf } from "../access/filters";
import { activeBinding, BindingError } from "../company/bindings";
import { personZone, serverZone } from "../company/clock";
import { openRooms } from "../company/rooms";
import { watchHermes, type Moment, type ReplyMoment } from "../live/watch";
import { conversationPlace } from "../schemas/conversation";
import { groupView } from "../schemas/group-id";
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
import { CALL_WAITS, type CallChoices } from "../schemas/calls";
import { topicView } from "../schemas/topic-id";
import { Calls, ownersOnly, type PersonSetting } from "./calls";
import { PresenceBoard } from "./presence";
import { Progress } from "./progress";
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

type Note = { title: string; body: string; actions?: { id: string; label: string }[] };

/** A note in a device's language, with its answer buttons; null when there is nothing to say. */
export type ComposeNote = (
  fact: NoteFact,
  language: string,
  options: { hideContent: boolean },
) => Note | null | Promise<Note | null>;

/** A device as it is stored, for a transport to deliver to. */
export interface StoredDevice {
  id: string;
  userId: string;
  transport: "web-push";
  endpoint: string;
  p256dh: string | null;
  auth: string | null;
  language: string;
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
  /** Replaces the timer of calls and of progress; returns how to call it off. */
  later?: (run: () => void, ms: number) => () => void;
  /** Replaces the watcher on the company's Hermes. */
  watch?: (
    tell: (moment: Moment) => void,
    tellReply: (moment: ReplyMoment) => void,
  ) => Promise<{ stop(): void }>;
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
/** Notes that wait for a device whose last push has no answer yet; past it the oldest is dropped. */
const MAX_WAITING = 8;
const SWEEP_MS = 15_000;
/** Questions told this soon after the watcher starts were open before it, so they ring nobody. */
const CATCHING_UP_MS = 30_000;
const KEY_ROW = "vapid";

/** A question stays open for the original listeners until the Bot reports an answer. */
interface OpenAsk {
  notice: Notice;
  heard: Map<string, { remaining: Set<string>; reached: boolean }>;
}

/** A note told only where the person was, away from the app, for the other devices once they leave. */
interface Held {
  notice: Notice;
  remaining: Set<string>;
  at: number;
}

/** A note nobody heard because these tabs showed its chat, until one of them is heard from again. */
interface Hidden extends Held {
  tabs: string[];
}

interface Notice {
  fact: NoteFact;
  id: string;
}

/** A note on its way to somebody, and the same note as one device gets it. */
interface Waiting {
  notice: Notice;
  userId: string;
  ask: boolean;
}
interface Parcel {
  device: typeof notificationDevice.$inferSelect;
  payload: string;
  options: PushOptions;
}

/** Repeated text is not an event identifier. Two hosts may issue identical row and run IDs. */
function eventOf(moment: Exclude<Moment, { kind: "answered" }>): string | undefined {
  const { fact } = moment;
  const source =
    moment.kind === "ask"
      ? moment.key
      : (moment.eventId ?? (fact.kind === "reply" ? fact.rowId : undefined));
  if (source === undefined) return undefined;
  const routine = fact.kind === "routine" || fact.kind === "routineFailed" ? fact.routineId : null;
  return JSON.stringify([fact.botId, fact.kind, routine, source]);
}

const registeredSession = (now: number) =>
  and(
    eq(session.id, notificationDevice.sessionId),
    eq(session.userId, notificationDevice.userId),
    gt(session.expiresAt, new Date(now)),
  );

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
 * One tag per conversation, so a newer note about it replaces the older one on a device; a
 * decision, a review or a takeover request keeps its own until it is answered, and a budget's stop
 * replaces its warning.
 */
const tagOf = (fact: NoteFact) => {
  switch (fact.kind) {
    case "reply":
    case "replyFailed":
    case "ask":
      return fact.topic === undefined
        ? `novogent-bot-${fact.botId}`
        : `novogent-topic-${fact.botId}-${fact.topic}`;
    case "working":
      return fact.topic === undefined
        ? `novogent-working-${fact.botId}`
        : `novogent-working-${fact.botId}-${fact.topic}`;
    case "groupReply":
    case "groupAsk":
      return `novogent-group-${fact.room.id}`;
    case "named":
      return `novogent-named-${fact.room.id}`;
    case "test":
      return "novogent-test";
    case "routine":
    case "routineFailed":
      return `novogent-routine-${fact.botId}-${fact.routineId}`;
    case "decision":
    case "takeover":
    case "review":
    case "rule":
      return `novogent-decision-${fact.decisionId}`;
    case "rulesWaiting":
      return "novogent-rules-waiting";
    case "ruleSettled":
      return `novogent-rule-${fact.title}`;
    case "botLeft":
      return `novogent-bot-left-${fact.name}`;
    case "repair":
      return `novogent-repair-${fact.repairId}`;
    case "plea":
      return `novogent-plea-${fact.botId || "company"}`;
    case "reminder":
      return `novogent-reminder-${fact.id}`;
    case "unsent":
      return `novogent-unsent-${fact.id}`;
    case "colleagues":
      return `novogent-colleagues-${fact.id}`;
    case "budget":
      if (fact.limit)
        return `novogent-limit-${fact.limit.of}-${fact.team || fact.botId || "company"}`;
      return `novogent-budget-${fact.plan ? "plan" : fact.team ? `team-${fact.team}` : fact.botId || "company"}`;
    case "card":
      return `novogent-card-${fact.cardId}`;
    case "cardQuiet":
      return `novogent-card-quiet-${fact.cardId}`;
    case "call":
      return `novogent-call-${fact.botId}`;
  }
};

/**
 * The conversation on screen that already shows the fact, as a tab names it. The main chat shows
 * its own replies, questions and results; a decision can originate in a separate topic and opens
 * its own page, even while the main chat is in front.
 */
const shownIn = (fact: NoteFact) => {
  switch (fact.kind) {
    case "reply":
    case "replyFailed":
    case "ask":
    case "call":
      return fact.topic === undefined ? fact.botId : topicView(fact.botId, fact.topic);
    case "routine":
    case "routineFailed":
      return fact.botId;
    case "groupReply":
    case "groupAsk":
    case "named":
      return groupView(fact.room.id);
    default:
      return "";
  }
};

/**
 * What a note may tell without a Bot: a test, a budget, working rules, a person's own reminder,
 * their message that could not go, what colleagues ask of each other, a wish to end the workspace's
 * pause and a group that names them.
 */
const OF_NO_BOT: ReadonlySet<NoteFact["kind"]> = new Set([
  "test",
  "budget",
  "rule",
  "rulesWaiting",
  "ruleSettled",
  "botLeft",
  "repair",
  "reminder",
  "unsent",
  "colleagues",
  "plea",
  "named",
]);

/** A Bot's chat or topic, at a stored message when one is named. */
const chatHref = (botId: string, topic?: string | null, rowId?: number | null) => {
  const at = new URLSearchParams();
  if (topic) at.set("topic", topic);
  if (rowId !== undefined && rowId !== null) at.set("row", String(rowId));
  const page = `/bots/${encodeURIComponent(botId)}`;
  return at.size > 0 ? `${page}?${at}` : page;
};

/** Where opening the note goes: the page of what it is about, a reply's own place in its chat. */
const hrefOf = (fact: NoteFact) => {
  switch (fact.kind) {
    case "reply":
    case "replyFailed":
    case "ask":
    case "call":
    case "working":
      return chatHref(fact.botId, fact.topic, "rowId" in fact ? fact.rowId : null);
    case "groupReply":
    case "groupAsk":
      return `/groups/${encodeURIComponent(fact.room.id)}`;
    case "named":
      return `/groups/${encodeURIComponent(fact.room.id)}?at=${encodeURIComponent(fact.at)}`;
    case "test":
      return "/settings/notifications";
    case "routine":
    case "routineFailed":
      return `/bots/${encodeURIComponent(fact.botId)}/routines/${encodeURIComponent(fact.routineId)}`;
    case "decision":
    case "review":
    case "takeover":
    case "rule":
      return `/company/decisions/${encodeURIComponent(fact.decisionId)}`;
    case "unsent":
    case "plea":
      return "/waiting";
    case "colleagues":
      return fact.event === "closed"
        ? `/colleagues?open=${encodeURIComponent(fact.id)}`
        : "/waiting";
    case "rulesWaiting":
      return "/company/decisions";
    case "ruleSettled":
      return "/company/rules";
    case "botLeft":
      return "/board";
    case "repair":
      if (fact.about === "app")
        return `/bots/${encodeURIComponent(fact.botId)}/connections?app=${encodeURIComponent(fact.app ?? "")}`;
      return fact.about === "connection"
        ? `/bots/${encodeURIComponent(fact.botId)}/connections?connection=${encodeURIComponent(fact.name)}`
        : "/waiting";
    case "reminder": {
      const place = conversationPlace(fact.chat);
      return !place
        ? "/"
        : place.kind === "group"
          ? `/groups/${encodeURIComponent(place.groupId)}`
          : chatHref(place.botId, place.topic, fact.rowId);
    }
    case "budget":
      return fact.limit ? "/waiting" : "/company/budget";
    case "card":
      return "/company";
    case "cardQuiet":
      return `/board/${encodeURIComponent(fact.cardId)}`;
  }
};

/**
 * Notifications from the server, so they reach a person whose tabs are all closed: the watcher
 * notices what the Bots do, and this tells the right devices of every person who wants to hear
 * about that Bot. Devices, choices and the push key pair are stored; presence, the questions still
 * open and the notes held for later live in memory.
 */
export class Notifier {
  /** The calls Bots make to people, on the same facts, access and presence as the notes. */
  readonly calls: Calls;
  private readonly progress: Progress;
  private readonly presence: PresenceBoard;
  private readonly now: () => number;
  private readonly deliver: Deliver;
  private readonly asks = new Map<string, OpenAsk>();
  private readonly received = new Map<string, number>();
  private readonly held = new Map<string, Map<string, Held>>();
  private readonly hidden = new Map<string, Map<string, Hidden>>();
  private readonly wasHere = new Map<string, boolean>();
  private keys: Promise<VapidKeys> | null = null;
  private watcher: { stop(): void } | null = null;
  private watchingSince = Number.NEGATIVE_INFINITY;
  private starting: Promise<void> | null = null;
  private queue: Promise<void> = Promise.resolve();
  /** The devices a push is on its way to, by id, each with the notes that wait behind it. */
  private readonly lanes = new Map<string, { waiting: Waiting[]; empty: Promise<void> }>();
  private readonly sweep: ReturnType<typeof setInterval>;
  private stopped = false;

  constructor(private readonly options: NotifierOptions) {
    this.now = options.now ?? Date.now;
    this.presence = new PresenceBoard(this.now);
    this.calls = new Calls({
      db: options.db,
      now: this.now,
      later: options.later ?? realLater,
      presence: this.presence,
      refreshPresence: (userId) => this.refreshPresence(userId),
      hears: (userId, fact) => this.hears(userId, fact),
      settingOf: (userId) => this.settingOf(userId),
      enqueue: (work) => this.enqueue(work),
      note: (id, fact) => void this.hear({ kind: "note", eventId: id, fact }),
    });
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
    this.progress = new Progress({
      db: options.db,
      now: this.now,
      later: options.later ?? realLater,
      listenersOf: (fact) => this.listenersOf(fact),
      hears: (userId, fact) => this.hears(userId, fact),
      settingOf: (userId) => this.settingOf(userId),
      compose: options.compose,
      placeOf: (fact) => ({ tag: tagOf(fact), href: hrefOf(fact) }),
      send: async (device, payload, pushOptions) => {
        const result = await this.deliver(device, payload, pushOptions).catch(() => ({
          status: 0,
          gone: false,
        }));
        await this.afterSend(device, result);
      },
      failed: () => options.log?.("notifications: could not send the progress of a reply"),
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
    this.calls.stop();
    this.progress.stop();
    this.watcher?.stop();
    this.watcher = null;
  }

  /** Resolves once every note already on its way has been handed to its device. */
  async idle(): Promise<void> {
    await this.queue;
    await Promise.all(Array.from(this.lanes.values(), (lane) => lane.empty));
  }

  // ── The person's choices ──────────────────────────────────────────────────

  async overview(
    userId: string,
    deviceId?: string,
    sessionId?: string,
  ): Promise<NotificationsOverview> {
    const { db } = this.options;
    const [devices, setting, bots, deviceBots, routines, callBots, keys] = await Promise.all([
      db
        .select({ device: notificationDevice })
        .from(notificationDevice)
        .innerJoin(session, registeredSession(this.now()))
        .where(eq(notificationDevice.userId, userId))
        .orderBy(asc(notificationDevice.createdAt))
        .then((rows) => rows.map((row) => row.device)),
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
      db.select().from(notificationCallBot).where(eq(notificationCallBot.userId, userId)),
      this.vapid(),
    ]);
    const current = devices.find(
      (device) => device.id === deviceId && device.sessionId === sessionId,
    );
    return {
      publicKey: keys.publicKey,
      device: { known: Boolean(current), enabled: current?.enabled ?? false },
      devices: devices.map((device) => ({
        id: device.id,
        label: device.label,
        enabled: device.enabled,
        createdAt: device.createdAt.getTime(),
        current: device.id === current?.id,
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
      calls: {
        ...setting.calls,
        offBots: callBots.filter((row) => !row.may).map((row) => row.botId),
        notAskedBots: callBots.filter((row) => !row.asked).map((row) => row.botId),
        ownBots: callBots.filter((row) => row.own).map((row) => row.botId),
      },
    };
  }

  /**
   * Signs a browser up for this person under the sign-in it calls with (`sessionId`), in place of
   * the subscription it renewed (`previous`). Only the same sign-in may refresh a registration.
   * Another sign-in gets a fresh ID so its worker cannot open a stale notification.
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
    const id = await db.transaction(async (tx) => {
      const now = this.now();
      const [owner] = await tx
        .select({ id: session.id })
        .from(session)
        .where(
          and(
            eq(session.id, sessionId),
            eq(session.userId, userId),
            gt(session.expiresAt, new Date(now)),
          ),
        );
      if (!owner) throw new NotificationsError("BAD_SUBSCRIPTION");
      const current = await tx
        .select()
        .from(notificationDevice)
        .where(
          inArray(
            notificationDevice.endpoint,
            input.previous ? [endpoint, input.previous] : [endpoint],
          ),
        );
      const prior = current.find((device) => device.endpoint === endpoint);
      const renewed = current.find(
        (device) =>
          device.endpoint !== endpoint &&
          device.userId === userId &&
          device.sessionId === sessionId,
      );
      const fields = {
        p256dh: keys.p256dh,
        auth: keys.auth,
        language: input.language,
        label: input.label,
      };
      if (prior?.userId === userId && prior.sessionId === sessionId) {
        if (renewed)
          await tx.delete(notificationDevice).where(eq(notificationDevice.id, renewed.id));
        await tx
          .update(notificationDevice)
          .set({
            ...fields,
            updatedAt: new Date(Math.max(now, prior.updatedAt.getTime() + 1)),
          })
          .where(eq(notificationDevice.id, prior.id));
        return prior.id;
      }
      // Reauthentication keeps the person's own choices, never their queued alerts.
      const choices = prior?.userId === userId ? prior : renewed;
      const bots = choices?.botDefault
        ? await tx
            .select({
              botId: notificationDeviceBot.botId,
              level: notificationDeviceBot.level,
            })
            .from(notificationDeviceBot)
            .where(eq(notificationDeviceBot.deviceId, choices.id))
        : [];
      if (renewed) await tx.delete(notificationDevice).where(eq(notificationDevice.id, renewed.id));
      if (prior) await tx.delete(notificationDevice).where(eq(notificationDevice.id, prior.id));
      const next = randomUUID();
      await tx.insert(notificationDevice).values({
        id: next,
        userId,
        sessionId,
        endpoint,
        transport: "web-push",
        enabled: choices?.enabled,
        botDefault: choices?.botDefault,
        createdAt: choices?.createdAt ?? new Date(now),
        updatedAt: new Date(now),
        ...fields,
      });
      if (bots.length)
        await tx
          .insert(notificationDeviceBot)
          .values(bots.map((bot) => ({ ...bot, deviceId: next })));
      const devices = await tx
        .select({ id: notificationDevice.id })
        .from(notificationDevice)
        .where(eq(notificationDevice.userId, userId))
        .orderBy(asc(notificationDevice.createdAt));
      const over = devices.length - MAX_DEVICES;
      if (over > 0)
        await tx.delete(notificationDevice).where(
          inArray(
            notificationDevice.id,
            devices
              .filter((device) => device.id !== next)
              .slice(0, over)
              .map((device) => device.id),
          ),
        );
      return next;
    });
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

  /**
   * Whether this phone shows the progress of long replies, as its app says for the sign-in it calls
   * with. A build that cannot draw it never says so, and gets none.
   */
  async setProgress(
    userId: string,
    sessionId: string,
    deviceId: string,
    shows: boolean,
  ): Promise<void> {
    const { db } = this.options;
    const [device] = await db
      .select({ id: notificationDevice.id })
      .from(notificationDevice)
      .where(
        and(
          eq(notificationDevice.id, deviceId),
          eq(notificationDevice.userId, userId),
          eq(notificationDevice.sessionId, sessionId),
        ),
      );
    if (!device) throw new NotificationsError("NOT_FOUND");
    if (shows) await db.insert(notificationProgress).values({ deviceId }).onConflictDoNothing();
    else await db.delete(notificationProgress).where(eq(notificationProgress.deviceId, deviceId));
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
    change: {
      hideContent?: boolean;
      quietHours?: QuietHours | null;
      calls?: Partial<CallChoices>;
    },
  ): Promise<void> {
    const set: Partial<typeof notificationSetting.$inferInsert> = {};
    if (change.hideContent !== undefined) set.hideContent = change.hideContent;
    if (change.quietHours !== undefined) {
      set.quietStart = change.quietHours?.start ?? null;
      set.quietEnd = change.quietHours?.end ?? null;
    }
    const { calls = {} } = change;
    if (calls.on !== undefined) set.calls = calls.on;
    if (calls.asked !== undefined) set.callAsked = calls.asked;
    if (calls.waiting !== undefined) set.callWaiting = calls.waiting;
    if (calls.waitMinutes !== undefined) set.callWaitMinutes = calls.waitMinutes;
    if (calls.stopped !== undefined) set.callStopped = calls.stopped;
    if (calls.own !== undefined) set.callOwn = calls.own;
    if (calls.ownInQuietHours !== undefined) set.callOwnQuiet = calls.ownInQuietHours;
    if (Object.keys(set).length === 0) return;
    await this.options.db
      .insert(notificationSetting)
      .values({ userId, ...set })
      .onConflictDoUpdate({ target: notificationSetting.userId, set });
    if (calls.on !== undefined) void this.reconcile();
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

  /**
   * Sends one note to the person's device now, wherever they are, and answers whether its push
   * service took it. The device has to be theirs and on, as for any other note.
   */
  async test(userId: string, deviceId: string): Promise<{ sent: boolean }> {
    const notice: Notice = {
      fact: { kind: "test", botId: "", botName: "" },
      id: randomUUID(),
    };
    const [parcel] = await this.pack({ notice, userId, ask: false }, [deviceId]);
    if (!parcel) throw new NotificationsError("NOT_FOUND");
    const { device, payload, options } = parcel;
    const result = await this.deliver(device, payload, options).catch(() => ({
      status: 0,
      gone: false,
    }));
    await this.afterSend(device, result);
    return { sent: !result.gone && result.status >= 200 && result.status < 300 };
  }

  // ── Where the person is ───────────────────────────────────────────────────

  presenceReport(userId: string, sessionId: string, input: PresenceInput): void {
    const tab = `${sessionId}\n${input.tab}`;
    void this.enqueue(async () => {
      if ("gone" in input) this.presence.gone(userId, tab, input.seq);
      else if (!this.presence.report(userId, sessionId, { ...input, tab })) return;
      await this.refreshPresence(userId);
      // Back in the app: what came meanwhile is there to see.
      if (!("gone" in input) && input.active && this.presence.isLive(userId, tab))
        this.held.delete(userId);
      await this.settleOne(userId);
    });
  }

  /** Presence cannot outlive a session or follow a browser to a different registration. */
  private async refreshPresence(userId: string) {
    const tabs = this.presence.live(userId);
    if (!tabs.length) return;
    const rows = await this.options.db
      .select({ id: session.id, device: notificationDevice.id })
      .from(session)
      .leftJoin(notificationDevice, eq(notificationDevice.sessionId, session.id))
      .where(and(eq(session.userId, userId), gt(session.expiresAt, new Date(this.now()))));
    for (const tab of tabs) {
      if (
        !rows.some((row) => row.id === tab.sessionId && (!tab.device || row.device === tab.device))
      ) {
        this.presence.forget(userId, tab.tab);
      }
    }
  }

  /**
   * Catches up with where people are: a question held while its chat was in front goes where the
   * person is once they look away, and once they leave, the questions still open and the notes
   * held for later go to the devices that have not heard them. A device never hears one twice.
   */
  settle(): Promise<void> {
    return this.enqueue(async () => {
      this.forgetExpired();
      const people = new Set([
        ...this.wasHere.keys(),
        ...this.presence.people(),
        ...this.hidden.keys(),
      ]);
      for (const ask of this.asks.values())
        for (const userId of ask.heard.keys()) people.add(userId);
      for (const userId of people) {
        await this.refreshPresence(userId);
        await this.settleOne(userId);
      }
    });
  }

  private async settleOne(userId: string): Promise<void> {
    await this.unhide(userId);
    for (const ask of this.asks.values()) {
      const heard = ask.heard.get(userId);
      if (!heard || heard.reached || !heard.remaining.size) continue;
      const { fact } = ask.notice;
      const devices = await this.hearingOf(fact, userId, heard.remaining);
      const audience = this.presence.audience(userId, shownIn(fact), devices);
      if (!audience) continue;
      await this.send(ask.notice, userId, audience.to, true);
      for (const id of audience.to) heard.remaining.delete(id);
      heard.reached = audience.to.length > 0 || audience.everyone;
      if (audience.everyone) heard.remaining.clear();
    }
    const here = this.presence.isHere(userId);
    if (this.wasHere.get(userId) && !here) {
      for (const ask of this.asks.values()) {
        const heard = ask.heard.get(userId);
        if (!heard?.remaining.size) continue;
        const rest = await this.hearingOf(ask.notice.fact, userId, heard.remaining);
        heard.remaining.clear();
        await this.send(ask.notice, userId, rest, true);
      }
      const fresh = this.now() - TTL_S.note * 1000;
      for (const held of this.held.get(userId)?.values() ?? []) {
        if (held.at <= fresh) continue;
        const devices = await this.hearingOf(held.notice.fact, userId, held.remaining);
        await this.send(held.notice, userId, devices, false);
      }
      this.held.delete(userId);
    }
    if (here) this.wasHere.set(userId, true);
    else this.wasHere.delete(userId);
  }

  // ── Telling ───────────────────────────────────────────────────────────────

  /** Keep replay protection for as long as a delivery could still reach its device. */
  private forgetExpired() {
    const cutoff = this.now() - TTL_S.note * 1000;
    for (const [id, at] of this.received) {
      if (at > cutoff) break;
      this.received.delete(id);
    }
  }

  /** What the watcher noticed, told to everyone who wants it, where they are. */
  hear(moment: Moment): Promise<void> {
    return this.enqueue(async () => {
      if (this.stopped) return;
      if (moment.kind === "answered") {
        this.asks.delete(moment.key);
        this.forgetReminder(moment.key);
        this.calls.answered(moment.key);
        return;
      }
      const fact = moment.fact;
      const ask = moment.kind === "ask";
      if (ask && this.asks.has(moment.key)) return;
      this.forgetExpired();
      const event = eventOf(moment);
      if (event && this.received.has(event)) return;
      // Before the devices are looked up: a call needs an open app, not a device signed up for notes.
      await this.calls.consider(
        ask ? moment.key : (event ?? randomUUID()),
        fact,
        fact.kind === "ask" && this.now() - this.watchingSince < CATCHING_UP_MS,
      );
      const listeners = await this.listenersOf(fact);
      if (!listeners.size) return;
      if (event) this.received.set(event, this.now());
      const notice = { fact, id: event ?? randomUUID() };
      const open: OpenAsk | null = ask ? { notice, heard: new Map() } : null;
      if (open && ask) this.asks.set(moment.key, open);
      for (const [userId, devices] of listeners) {
        // Before anything is kept: a note replaces the one before it about the same Bot.
        if (!(await this.hears(userId, fact))) continue;
        await this.refreshPresence(userId);
        const audience = this.presence.audience(userId, shownIn(fact), devices);
        const remaining = new Set(devices.filter((id) => !audience?.to.includes(id)));
        open?.heard.set(userId, {
          remaining,
          reached: Boolean(audience?.to.length),
        });
        if (!ask) {
          const held = { notice, remaining, at: this.now() };
          this.hold(userId, held, audience);
          this.hide(userId, held, audience);
        }
        if (audience) await this.send(notice, userId, audience.to, ask);
      }
    });
  }

  /** A decision's reminder still kept for later has nothing left to say once it is answered. */
  private forgetReminder(key: string): void {
    for (const kept of [this.held, this.hidden])
      for (const mine of kept.values())
        for (const [tag, { notice }] of mine)
          if (notice.fact.kind === "decision" && key === `decision:${notice.fact.decisionId}`)
            mine.delete(tag);
  }

  private async hears(userId: string, fact: NoteFact): Promise<boolean> {
    const { db } = this.options;
    const [access, own] = await Promise.all([
      accessFor({ db }, userId),
      readConversationsWith(db, userId, fact.botId),
    ]);
    // Some facts ask for no right, and a closed account hears none of them.
    if (!access.person) return false;
    const rooms = await openRooms(db, access, "room" in fact ? [fact.room] : []);
    return hearsOf(access, fact, own, rooms);
  }

  /** Kept for the devices the person is not at, while they are at one but not in the app. */
  private hold(
    userId: string,
    held: Held,
    audience: { to: string[]; everyone: boolean } | null,
  ): void {
    const mine = this.held.get(userId) ?? new Map<string, Held>();
    const { fact } = held.notice;
    mine.delete(tagOf(fact));
    if (audience && !audience.everyone && held.remaining.size && !this.presence.isActive(userId)) {
      mine.set(tagOf(fact), held);
    }
    if (mine.size > 0) this.held.set(userId, mine);
    else this.held.delete(userId);
  }

  /** Kept while the tabs that showed its chat may have closed without saying goodbye. */
  private hide(
    userId: string,
    held: Held,
    audience: { to: string[]; everyone: boolean } | null,
  ): void {
    const mine = this.hidden.get(userId) ?? new Map<string, Hidden>();
    const { fact } = held.notice;
    mine.delete(tagOf(fact));
    if (!audience) {
      const tabs = this.presence.viewers(userId, shownIn(fact));
      mine.set(tagOf(fact), { ...held, tabs });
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
        const devices = await this.hearingOf(kept.notice.fact, userId, kept.remaining);
        const audience = this.presence.audience(userId, shownIn(kept.notice.fact), devices);
        if (!audience) continue;
        for (const id of audience.to) kept.remaining.delete(id);
        this.hold(userId, kept, audience);
        await this.send(kept.notice, userId, audience.to, false);
      }
    }
    if (mine.size === 0) this.hidden.delete(userId);
  }

  /**
   * Hands a note to each device's own lane. The queue never waits for a push address, which a
   * member names and which may answer slowly or not at all.
   */
  private async send(notice: Notice, userId: string, to: string[], ask: boolean): Promise<void> {
    for (const parcel of await this.pack({ notice, userId, ask }, to)) {
      const { id } = parcel.device;
      const lane = this.lanes.get(id);
      if (!lane) {
        const waiting: Waiting[] = [];
        this.lanes.set(id, { waiting, empty: this.drain(parcel, waiting) });
        continue;
      }
      lane.waiting.push({ notice, userId, ask });
      if (lane.waiting.length > MAX_WAITING) lane.waiting.shift();
    }
  }

  /** Delivers one device's notes in order. One that waited is packed again, as it stands now. */
  private async drain(first: Parcel, waiting: Waiting[]): Promise<void> {
    const { id } = first.device;
    let parcel: Parcel | undefined = first;
    for (;;) {
      if (parcel) {
        const { device, payload, options } = parcel;
        try {
          const result = await this.deliver(device, payload, options).catch(() => ({
            status: 0,
            gone: false,
          }));
          await this.afterSend(device, result);
        } catch {
          this.options.log?.("notifications: could not record what became of a push");
        }
      }
      const next = waiting.shift();
      if (!next) break;
      [parcel] = await this.pack(next, [id]).catch(() => {
        this.options.log?.("notifications: could not prepare a note that waited");
        return [];
      });
    }
    this.lanes.delete(id);
  }

  /** A note as each of the devices gets it, for those that may still hear it. */
  private async pack({ notice, userId, ask }: Waiting, to: string[]): Promise<Parcel[]> {
    if (to.length === 0 || this.stopped) return [];
    const { fact } = notice;
    const { db } = this.options;
    if (fact.botId) {
      try {
        await activeBinding(db, fact.botId);
      } catch (error) {
        if (error instanceof BindingError) return [];
        throw error;
      }
    } else if (!OF_NO_BOT.has(fact.kind)) return [];
    // Read as the note leaves, so one held or queued before the access ended is never sent.
    if (!(await this.hears(userId, fact))) return [];
    const setting = await this.settingOf(userId);
    if (!this.options.deliver) await this.vapid();
    const at = this.now();
    const devices = await db
      .select({ device: notificationDevice })
      .from(notificationDevice)
      .innerJoin(session, registeredSession(at))
      .where(
        and(
          eq(notificationDevice.userId, userId),
          eq(notificationDevice.enabled, true),
          inArray(notificationDevice.id, to),
        ),
      );
    if (this.stopped) return [];
    const silent = inQuietHours(setting.quietHours, at);
    const { hideContent } = setting;
    const notes = await Promise.all(
      devices.map(async ({ device }) => ({
        device,
        text: await this.options.compose(fact, device.language, { hideContent }),
      })),
    );
    if (this.stopped) return [];
    return notes.flatMap(({ device, text }) => {
      if (!text) return [];
      const decision = fact.kind === "decision" || fact.kind === "rule" ? fact.decisionId : null;
      const about = decision ? { decision } : fact.kind === "call" ? { call: fact.botId } : null;
      const payload = JSON.stringify({
        title: text.title,
        body: text.body,
        tag: tagOf(fact),
        href: hrefOf(fact),
        id: createHash("sha256")
          .update(device.id)
          .update("\0")
          .update(notice.id)
          .digest("base64url"),
        device: device.id,
        at,
        // A phone keeps the notes of one Bot together, also those that open a page of the company.
        ...(fact.botId ? { bot: fact.botId } : {}),
        ...(ask ? { ask: true } : {}),
        ...(silent ? { silent: true } : {}),
        // The service worker answers from a button without opening the app.
        ...(about && text.actions?.length
          ? {
              ...about,
              actions: text.actions.map((action) => ({
                action: action.id,
                title: action.label,
              })),
            }
          : {}),
      });
      // Every note is about something the person set going: worth waking a phone for.
      const options: PushOptions = {
        ttl: ask && !decision ? TTL_S.ask : TTL_S.note,
        urgency: "high",
      };
      return [{ device, payload, options }];
    });
  }

  /** A device the push service says is gone, or that refuses this installation's key, is forgotten. */
  private async afterSend(
    device: typeof notificationDevice.$inferSelect,
    result: PushResult,
  ): Promise<void> {
    if (this.stopped) return;
    if (result.gone || result.status === 401 || result.status === 403) {
      // A refused signature can be this installation's subject or key rather than the device's.
      if (!result.gone) {
        this.options.log?.(
          `notifications: push signature refused (${result.status}), forgetting the device until it registers again`,
        );
      }
      await this.options.db
        .delete(notificationDevice)
        .where(
          and(
            eq(notificationDevice.id, device.id),
            eq(notificationDevice.updatedAt, device.updatedAt),
          ),
        );
      void this.reconcile();
      return;
    }
    if (result.status < 200 || result.status >= 300) {
      this.options.log?.(`notifications: a push failed (${result.status || "unreachable"})`);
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
    const [owners, devices, defaults, levels, deviceLevels, routineMuted] = await Promise.all([
      ownersOnly(fact)
        ? db.select({ id: user.id }).from(user).where(openOwner)
        : Promise.resolve(null),
      db
        .select({
          id: notificationDevice.id,
          userId: notificationDevice.userId,
          botDefault: notificationDevice.botDefault,
        })
        .from(notificationDevice)
        .innerJoin(session, registeredSession(this.now()))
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
  private async hearingOf(
    fact: NoteFact,
    userId: string,
    remaining: ReadonlySet<string>,
  ): Promise<string[]> {
    return (
      (await this.listenersOf(fact, userId)).get(userId)?.filter((id) => remaining.has(id)) ?? []
    );
  }

  private async settingOf(userId: string): Promise<PersonSetting> {
    const { db } = this.options;
    const [row] = await db
      .select()
      .from(notificationSetting)
      .where(eq(notificationSetting.userId, userId));
    const quietHours =
      row && row.quietStart !== null && row.quietEnd !== null
        ? {
            start: row.quietStart,
            end: row.quietEnd,
            timeZone: (await personZone(db, userId)) ?? serverZone(),
          }
        : null;
    return {
      hideContent: row?.hideContent ?? false,
      quietHours,
      botDefault: row?.botDefault ?? "all",
      calls: {
        on: row?.calls ?? false,
        asked: row?.callAsked ?? true,
        waiting: row?.callWaiting ?? true,
        waitMinutes: CALL_WAITS.find((minutes) => minutes === row?.callWaitMinutes) ?? 5,
        stopped: row?.callStopped ?? false,
        own: row?.callOwn ?? false,
        ownInQuietHours: row?.callOwnQuiet ?? false,
      },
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

  /** Watches Hermes while some device is on or somebody lets Bots call, and lets go of it otherwise. */
  private async reconcile(): Promise<void> {
    if (this.stopped) return;
    const { db } = this.options;
    const wanted = await Promise.all([
      db
        .select({ id: notificationDevice.id })
        .from(notificationDevice)
        .innerJoin(session, registeredSession(this.now()))
        .where(eq(notificationDevice.enabled, true))
        .limit(1),
      db
        .select({ id: notificationSetting.userId })
        .from(notificationSetting)
        .where(eq(notificationSetting.calls, true))
        .limit(1),
    ]).catch(() => []);
    const any = wanted.some((rows) => rows.length > 0);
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
      this.calls.forgetWaiting();
      this.progress.forget();
    }
  }

  private async startWatcher(): Promise<void> {
    const tell = (moment: Moment) => void this.hear(moment);
    const tellReply = (moment: ReplyMoment) => this.progress.follow(moment);
    this.watchingSince = this.now();
    try {
      const watcher = this.options.watch
        ? await this.options.watch(tell, tellReply)
        : watchHermes(this.options, tell, tellReply);
      if (this.stopped) watcher.stop();
      else this.watcher = watcher;
    } catch {
      // Hermes is away: the next sweep tries again.
      this.options.log?.("notifications: cannot watch Hermes yet");
    }
  }

  /** Runs one change at a time, so a note and a presence report never interleave. */
  private enqueue(work: () => Promise<void>): Promise<void> {
    const next = this.queue.then(work).catch(() => {
      this.options.log?.("notifications: could not process a notification or presence change");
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

const realLater = (run: () => void, ms: number) => {
  const timer = setTimeout(run, ms);
  timer.unref();
  return () => clearTimeout(timer);
};

/** The running notifications for this database, for the API procedures. */
export function notifierFor(db: Database): Notifier {
  const notifier = notifiers.get(db);
  if (!notifier) throw new Error("Notifications are not started for this database");
  return notifier;
}
