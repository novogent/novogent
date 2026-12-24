import { randomUUID } from "node:crypto";

import { readConversationsWith } from "@novogent/auth/conversations";
import type { Database } from "@novogent/db";
import { openAccount, openOwner } from "@novogent/auth/people";
import { user } from "@novogent/db/schema/auth";
import { decision } from "@novogent/db/schema/company";
import {
  notificationBot,
  notificationCallBot,
  notificationOwnCall,
  notificationSetting,
} from "@novogent/db/schema/notifications";
import { and, eq, lt } from "drizzle-orm";

import { activeBinding, BindingError } from "../company/bindings";
import { personZone, serverZone } from "../company/clock";
import type {
  CallChoices,
  CallNote,
  CallPersonInput,
  CallPersonResult,
  CallWhy,
  RingingCall,
  SettleCallInput,
} from "../schemas/calls";
import {
  inQuietHours,
  type BotNotifyLevel,
  type ClockedQuietHours,
  type NoteFact,
} from "../schemas/notifications";
import { dayKey } from "../schemas/time-zone";
import { topicView } from "../schemas/topic-id";
import {
  callFor,
  REFUSAL_WORDS,
  ringRefusal,
  type CallReason,
  type RingRefusal,
} from "./call-rules";
import type { PresenceBoard } from "./presence";

/** How long a call rings before it counts as missed. */
export const RING_MS = 45_000;
/** A matter that rang, or was held back, is remembered this long. */
const MATTER_MS = 24 * 60 * 60_000;
/** An asked-for call tried again under the same name within this time is the same call. */
const ASKED_AGAIN_MS = 10 * 60_000;
/** The same for a matter a Bot judged itself, which is stored. */
const OWN_MATTER_MS = 30 * 24 * 60 * 60_000;
/** The device that answered needs this long to say that the person is on a call. */
const ANSWERED_MS = 30_000;

/** What an open app hears about calls. */
export type CallEvent =
  | { type: "call"; call: RingingCall | null }
  | { type: "callNote"; note: CallNote };

export interface PersonSetting {
  hideContent: boolean;
  quietHours: ClockedQuietHours | null;
  botDefault: BotNotifyLevel;
  calls: CallChoices;
}

/** What the notifier lends its calls, so both go by one queue, one presence and one access rule. */
export interface CallsHost {
  db: Database;
  now: () => number;
  /** Runs `run` once after `ms`; returns how to call it off. */
  later: (run: () => void, ms: number) => () => void;
  presence: PresenceBoard;
  refreshPresence: (userId: string) => Promise<void>;
  hears: (userId: string, fact: NoteFact) => Promise<boolean>;
  settingOf: (userId: string) => Promise<PersonSetting>;
  enqueue: (work: () => Promise<void>) => Promise<void>;
  note: (id: string, fact: Extract<NoteFact, { kind: "call" }>) => void;
}

/** A call before it rings. */
interface Matter {
  userId: string;
  /** Names the matter for the person; an answer to a question names the same one. */
  key: string;
  reason: CallReason;
  why: CallWhy;
  botId: string;
  botName: string;
  topic?: string;
}

interface Ringing {
  matter: Matter;
  call: RingingCall;
  callOff: () => void;
}

/** Whether only the installation's owners are told `fact`. */
export const ownersOnly = (fact: NoteFact): boolean => "forOwner" in fact && fact.forOwner === true;

/**
 * The calls Bots make to people inside the app. The server owns each one from its first ring until
 * someone answers, declines or misses it, and keeps it in memory, so a restart rings nothing old.
 */
export class Calls {
  private readonly ringing = new Map<string, Ringing>();
  /** The person's last settled call, so a late press still reaches the Bot it was about. */
  private readonly settled = new Map<string, Pick<RingingCall, "id" | "botId" | "why">>();
  private readonly lastRing = new Map<string, number>();
  private readonly answeredAt = new Map<string, number>();
  /** Matters already rung or held back, by person and matter, with when. */
  private readonly seen = new Map<string, number>();
  /** Questions that ring later, by matter. */
  private readonly waiting = new Map<string, Set<() => void>>();
  /** Those questions, until they are answered. */
  private readonly open = new Set<string>();
  private readonly apps = new Map<string, Set<(event: CallEvent) => void>>();

  constructor(private readonly host: CallsHost) {}

  stop(): void {
    for (const { callOff } of this.ringing.values()) callOff();
    this.ringing.clear();
    this.forgetWaiting();
  }

  forgetWaiting(): void {
    for (const timers of this.waiting.values()) for (const callOff of timers) callOff();
    this.waiting.clear();
    this.open.clear();
  }

  /** Follows the person's calls in an open app, from the one ringing now; returns the release. */
  subscribe(userId: string, tell: (event: CallEvent) => void): () => void {
    const apps = this.apps.get(userId) ?? new Set();
    this.apps.set(userId, apps);
    apps.add(tell);
    tell({ type: "call", call: this.ringing.get(userId)?.call ?? null });
    return () => {
      apps.delete(tell);
      if (apps.size === 0 && this.apps.get(userId) === apps) this.apps.delete(userId);
    };
  }

  // ── What the notifier noticed ─────────────────────────────────────────────

  /**
   * Rings, now or after the wait each person chose, for a fact worth a call. Runs in the queue.
   * `old` marks a question that was open before the server looked: it never rings.
   */
  async consider(key: string, fact: NoteFact, old: boolean): Promise<void> {
    const about = callFor(fact);
    if (!about) return;
    const people = await this.host.db
      .select({ id: user.id, minutes: notificationSetting.callWaitMinutes })
      .from(notificationSetting)
      .innerJoin(user, eq(user.id, notificationSetting.userId))
      .where(and(eq(notificationSetting.calls, true), ownersOnly(fact) ? openOwner : openAccount));
    for (const { id: userId, minutes } of people) {
      if (this.repeated(userId, key, MATTER_MS)) continue;
      this.remember(userId, key);
      if (old) continue;
      const ring = () => this.ringAbout(userId, key, fact, about);
      if (about.reason !== "waiting" || minutes <= 0) {
        await ring();
        continue;
      }
      const timers = this.waiting.get(key) ?? new Set<() => void>();
      this.waiting.set(key, timers);
      const callOff = this.host.later(() => {
        timers.delete(callOff);
        if (timers.size === 0) this.waiting.delete(key);
        // It may be answered while this ring stands in the queue.
        void this.host.enqueue(async () => {
          if (this.open.has(key)) await ring();
        });
      }, minutes * 60_000);
      this.open.add(key);
      timers.add(callOff);
    }
  }

  /** The matter was settled: it does not ring any more, and stops where it rings. */
  answered(key: string): void {
    for (const callOff of this.waiting.get(key) ?? []) callOff();
    this.waiting.delete(key);
    this.open.delete(key);
    for (const [userId, { matter }] of this.ringing) if (matter.key === key) this.take(userId);
  }

  private async ringAbout(
    userId: string,
    key: string,
    fact: NoteFact,
    { reason, why }: { reason: "waiting" | "stopped"; why: CallWhy },
  ): Promise<void> {
    if (!(await this.host.hears(userId, fact))) return;
    const topic = await this.topicOf(userId, fact);
    const { botId, botName } = fact;
    const matter: Matter = {
      userId,
      key,
      reason,
      why,
      botId,
      botName,
      ...(topic ? { topic } : {}),
    };
    if (!(await this.reaches(matter))) return;
    if ((await this.refusalOf(matter, false, 0)) === null) await this.ring(matter);
  }

  /** The topic a fact belongs to when the person reads it; their main conversation otherwise. */
  private async topicOf(userId: string, fact: NoteFact): Promise<string | undefined> {
    if ("topic" in fact) return fact.topic;
    if (!("decisionId" in fact)) return undefined;
    const { db } = this.host;
    const [[row], own] = await Promise.all([
      db.select({ topic: decision.topic }).from(decision).where(eq(decision.id, fact.decisionId)),
      readConversationsWith(db, userId, fact.botId),
    ]);
    const topic = row?.topic;
    return topic && (own.topics.has(topic) || own.shared.has(topic)) ? topic : undefined;
  }

  // ── What a Bot asks for ───────────────────────────────────────────────────

  /**
   * A Bot calls `userId`. `unprompted` says its turn may hold an outsider's words, so nobody is
   * known to have asked: such a call has to meet the rules of the Bot's own judgment. What does not
   * ring leaves the person one note.
   */
  place(
    who: { userId: string; botId: string; botName: string; topic?: string; unprompted: boolean },
    input: CallPersonInput,
  ): Promise<CallPersonResult> {
    return new Promise((resolve, reject) => {
      const { unprompted, ...about } = who;
      if (input.because === "asked" && unprompted)
        return resolve({
          ringing: false,
          message:
            "An outside event started this work, so nobody asked for this call. Only if it meets " +
            "the rule for own_judgment, run this again with that and if_waits.",
        });
      void this.host.enqueue(() => this.placeNow(about, input).then(resolve, reject));
    });
  }

  private async placeNow(
    about: Pick<Matter, "userId" | "botId" | "botName" | "topic">,
    input: CallPersonInput,
  ): Promise<CallPersonResult> {
    const own = input.because === "own_judgment";
    const name = input.matter.toLowerCase();
    const matter: Matter = {
      ...about,
      key: `${input.because}\n${about.botId}\n${name}`,
      reason: own ? "own" : "asked",
      why: own
        ? { kind: "own", text: input.reason, ifWaits: input.if_waits }
        : { kind: "asked", text: input.reason },
    };
    if (!(await this.reaches(matter)))
      return { ringing: false, message: "This person cannot open a conversation with you." };
    const { userId, botId } = about;
    const today = own
      ? dayKey(this.host.now(), (await personZone(this.host.db, userId)) ?? serverZone())
      : "";
    const before = own ? await this.ownMatters(userId, botId) : [];
    const refusal = await this.refusalOf(
      matter,
      own
        ? before.some((row) => row.matter === name)
        : this.repeated(userId, matter.key, ASKED_AGAIN_MS),
      before.filter((row) => row.rangOn === today).length,
    );
    if (refusal === "repeated") return { ringing: false, message: REFUSAL_WORDS.repeated };
    // Stored before it rings, so no failure or restart gives the Bot another try.
    if (own)
      await this.host.db.insert(notificationOwnCall).values({
        userId,
        botId,
        matter: name,
        rangOn: refusal === null ? today : null,
        createdAt: new Date(this.host.now()),
      });
    else this.remember(userId, matter.key);
    if (refusal === null) {
      await this.ring(matter);
      return {
        ringing: true,
        message:
          "It rings on their open apps for 45 seconds. If nobody answers they get a note, so do not call again.",
      };
    }
    await this.leaveNote(randomUUID(), matter, false);
    return {
      ringing: false,
      message: `${REFUSAL_WORDS[refusal]} They got a note with your reason instead; do not try again.`,
    };
  }

  /** What the Bot tried to call this person about on its own judgment lately. */
  private async ownMatters(userId: string, botId: string) {
    const { db } = this.host;
    await db
      .delete(notificationOwnCall)
      .where(lt(notificationOwnCall.createdAt, new Date(this.host.now() - OWN_MATTER_MS)));
    return db
      .select({ matter: notificationOwnCall.matter, rangOn: notificationOwnCall.rangOn })
      .from(notificationOwnCall)
      .where(and(eq(notificationOwnCall.userId, userId), eq(notificationOwnCall.botId, botId)));
  }

  // ── Ringing ───────────────────────────────────────────────────────────────

  /** Whether the Bot still works and the person may talk with it where the call would open. */
  private async reaches(matter: Matter): Promise<boolean> {
    try {
      await activeBinding(this.host.db, matter.botId);
    } catch (error) {
      if (error instanceof BindingError) return false;
      throw error;
    }
    return this.host.hears(matter.userId, noteOf(matter, false));
  }

  private async refusalOf(
    { userId, botId, reason, topic }: Matter,
    repeated: boolean,
    ownRingsToday: number,
  ): Promise<RingRefusal | null> {
    const { db, presence } = this.host;
    await this.host.refreshPresence(userId);
    const [setting, [bot], level] = await Promise.all([
      this.host.settingOf(userId),
      db
        .select({
          may: notificationCallBot.may,
          asked: notificationCallBot.asked,
          own: notificationCallBot.own,
        })
        .from(notificationCallBot)
        .where(and(eq(notificationCallBot.userId, userId), eq(notificationCallBot.botId, botId))),
      this.levelOf(userId, botId),
    ]);
    const now = this.host.now();
    const last = this.lastRing.get(userId);
    return ringRefusal({
      reason,
      choices: setting.calls,
      level: level ?? setting.botDefault,
      botMay: bot?.may ?? true,
      botAsked: bot?.asked ?? true,
      botOwn: bot?.own ?? false,
      quiet: inQuietHours(setting.quietHours, now),
      viewing: presence.viewers(userId, topic ? topicView(botId, topic) : botId).length > 0,
      onCall:
        presence.isOnCall(userId) ||
        now - (this.answeredAt.get(userId) ?? Number.NEGATIVE_INFINITY) < ANSWERED_MS,
      ringing: this.ringing.has(userId),
      repeated,
      sinceRingMs: last === undefined ? null : now - last,
      ownRingsToday,
    });
  }

  private async levelOf(userId: string, botId: string): Promise<BotNotifyLevel | undefined> {
    const [row] = await this.host.db
      .select({ level: notificationBot.level })
      .from(notificationBot)
      .where(and(eq(notificationBot.userId, userId), eq(notificationBot.botId, botId)));
    return row?.level;
  }

  private async ring(matter: Matter): Promise<void> {
    const { userId, botId, botName, topic, why } = matter;
    const { hideContent } = await this.host.settingOf(userId);
    const call: RingingCall = {
      id: randomUUID(),
      botId,
      botName,
      topic: topic ?? null,
      why,
      hideContent,
    };
    const callOff = this.host.later(() => {
      if (this.ringing.get(userId)?.call.id === call.id) this.untaken(userId);
    }, RING_MS);
    this.ringing.set(userId, { matter, call, callOff });
    this.lastRing.set(userId, this.host.now());
    this.tell(userId, { type: "call", call });
  }

  /**
   * One device's answer. The first one takes the call away in the same step that checks it, so a
   * second device finds none.
   */
  async settle(userId: string, { id, as }: SettleCallInput): Promise<RingingCall | null> {
    const current = this.ringing.get(userId);
    const mine = current?.call.id === id ? current : null;
    const last = this.settled.get(userId);
    const about = mine?.call ?? (last?.id === id ? last : null);
    if (mine && as === "answer") {
      this.take(userId);
      this.answeredAt.set(userId, this.host.now());
      return mine.call;
    }
    if (mine) this.untaken(userId);
    const kind = about?.why.kind;
    if (as === "declineAndStop" && about && (kind === "own" || kind === "asked"))
      await this.setBot(userId, about.botId, { [kind]: false });
    return null;
  }

  /** Ends the ringing call for every device. */
  private take(userId: string): Ringing | null {
    const current = this.ringing.get(userId);
    if (!current) return null;
    current.callOff();
    this.ringing.delete(userId);
    this.settled.set(userId, current.call);
    this.tell(userId, { type: "call", call: null });
    return current;
  }

  /** Declined or missed. A question, a decision or a failure has a note of its own already. */
  private untaken(userId: string): void {
    const ended = this.take(userId);
    if (ended && (ended.matter.reason === "asked" || ended.matter.reason === "own"))
      void this.host.enqueue(() => this.leaveNote(ended.call.id, ended.matter, true));
  }

  private async leaveNote(id: string, matter: Matter, rang: boolean): Promise<void> {
    const { userId, botId, botName, topic } = matter;
    const fact = noteOf(matter, rang);
    this.host.note(id, fact);
    const level =
      (await this.levelOf(userId, botId)) ?? (await this.host.settingOf(userId)).botDefault;
    if (level === "off") return;
    const { text, ifWaits, asked } = fact;
    this.tell(userId, {
      type: "callNote",
      note: { id, botId, botName, topic: topic ?? null, text, ifWaits, asked, rang },
    });
  }

  private tell(userId: string, event: CallEvent): void {
    for (const tell of this.apps.get(userId) ?? []) tell(event);
  }

  // ── Kept ──────────────────────────────────────────────────────────────────

  /** Whether the Bot may call this person, may say that they asked, and may on its own judgment. */
  async setBot(
    userId: string,
    botId: string,
    set: { may?: boolean; asked?: boolean; own?: boolean },
  ): Promise<void> {
    await this.host.db
      .insert(notificationCallBot)
      .values({ userId, botId, ...set })
      .onConflictDoUpdate({
        target: [notificationCallBot.userId, notificationCallBot.botId],
        set,
      });
  }

  private repeated(userId: string, key: string, within: number): boolean {
    const at = this.seen.get(`${userId}\n${key}`);
    return at !== undefined && this.host.now() - at < within;
  }

  private remember(userId: string, key: string): void {
    const now = this.host.now();
    for (const [each, at] of this.seen) if (now - at >= MATTER_MS) this.seen.delete(each);
    this.seen.set(`${userId}\n${key}`, now);
  }
}

/** The note a call leaves; a call about a fact with a note of its own uses it for its access alone. */
function noteOf(
  { userId, botId, botName, topic, why }: Matter,
  rang: boolean,
): Extract<NoteFact, { kind: "call" }> {
  return {
    kind: "call",
    botId,
    botName,
    forUser: userId,
    ...(topic ? { topic } : {}),
    text: why.kind === "asked" || why.kind === "own" ? why.text : "",
    ifWaits: why.kind === "own" ? why.ifWaits : null,
    asked: why.kind === "asked",
    rang,
  };
}
