import { randomBytes, randomInt } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";

import type { Database } from "@novogent/db";
import { carryOn } from "@novogent/db/schema/carry-on";
import { eq } from "drizzle-orm";

import { keepBackupReply } from "../company/backup-replies";
import type { CarryOn } from "../schemas/carry-on";
import type { ChatEvent } from "../schemas/chat";
import { personId } from "../schemas/person";
import { failureFix } from "../schemas/turn-failure";
import { carryStep, type Ending } from "./ending";
import { carryNote } from "./note";
import { mayReachOutside } from "./reach";
import { setWait } from "./waits";

// A reply a person asked for that a usage limit stops goes on by itself once the limit ends, and one
// that a restart of Hermes cut off goes on as soon as Hermes is back. The desk follows a chat from the person's message until its turn ended, keeps the turn as one row of
// `carry_on`, and at the due time starts a turn in the person's name that finishes the work.

const DAY_MS = 24 * 60 * 60_000;
/** The times a reply goes on by itself after a limit. */
const LIMIT_ATTEMPTS = 3;
/** The times a reply goes on by itself after a restart. */
const RESTART_ATTEMPTS = 2;
/** A reply cut off longer ago than this goes on only when a person says so. */
const RECENT_MS = 15 * 60_000;
/** The pause before a reply that was cut off goes on, in which a person can still stop it. */
const RESUME_MS = 5_000;
/** When the stored history is read for how a turn ended that nobody saw end; the last one repeats. */
const LOOKS_MS = [0, 3_000, 10_000, 30_000, 60_000] as const;
/** How far Hermes's clock and the row's last sign of work may lie apart. */
const SLACK_MS = 60_000;
/** What only a Bot at work on its turn sends. */
const WORK: ReadonlySet<ChatEvent["type"]> = new Set([
  "text",
  "reasoning",
  "step.start",
  "step.progress",
  "step.end",
]);
/** How often the last sign of work is written down. */
const MOVED_MS = 30_000;
/** Added to the end of a limit, so the chats one limit stopped do not all start in one second. */
const LATER_MS = [10_000, 60_000] as const;
/** The longest one timer runs: a computer that slept past the moment notices it this soon. */
const NAP_MS = 60_000;
/** How long a chat with no turn to keep is still followed, for the turn its message starts. */
const LINGER_MS = 2 * 60_000;
/** The longest a message waits for the desk to follow its chat. */
const READY_MS = 2_000;
const RECONNECT_MS = 5_000;
/** The longest the desk waits to hear a chat before it starts a turn there. */
const HEARD_MS = 10_000;
/** A Bot that cannot be reached, or works on something else, is asked again after this pause. */
const AGAIN_MS = 30_000;
/** After this many of those the reply waits for a person. */
const AGAIN_TIMES = 20;
/** A turn the desk sent that has not begun by now is not going to. */
const START_MS = 10 * 60_000;

export interface ChatPlace {
  botId: string;
  /** Null for the Bot's own Bot Chat. */
  topic: string | null;
}

type Row = typeof carryOn.$inferSelect;
export type OwedTurn = Pick<Row, "botId" | "topic" | "userId">;

/** What the desk needs from the server. */
export interface CarryOnSources {
  db: Database;
  /** The chat's events until `signal` aborts, beginning with its state as it stands. */
  follow(chat: ChatPlace, signal: AbortSignal): AsyncIterable<ChatEvent>;
  /**
   * Whether the Bot may go on for the person now. `gone`: they may no longer use this chat.
   * `held`: the workspace is paused or a budget stops the Bot. Throws while the Bot is out of reach.
   */
  may(turn: OwedTurn): Promise<"go" | "held" | "gone">;
  /** How the chat's newest turn ended, by its stored history. Throws while the Bot is out of reach. */
  ending(chat: ChatPlace): Promise<Ending>;
  /** Starts a turn in the chat with the server's words, in the person's name and with their rights. */
  send(turn: OwedTurn, text: string): Promise<void>;
  now?: () => number;
}

interface Chat extends ChatPlace {
  key: string;
  row: Row | null;
  /** Whether the running turn is the one `row` keeps; null between turns. */
  turn: "kept" | "other" | null;
  /** The desk's own turn was sent and has not begun yet. */
  sent: boolean;
  /** The person's next turn is a call's, which is never kept. */
  call: boolean;
  /** The running step that may reach somebody outside, by its call. */
  step: string | null;
  following: { done: AbortController; ready: Promise<void> } | null;
  timer: ReturnType<typeof setTimeout> | null;
  again: number;
}

const chatKey = ({ botId, topic }: ChatPlace) => `${botId}/${topic ?? ""}`;
const newId = () => randomBytes(12).toString("base64url");
const personOf = (id: string | undefined) =>
  id?.startsWith("person:") ? id.slice("person:".length) : null;

/** The row as its chat shows it; null for a turn that is only being written. */
function shown(row: Row | null): CarryOn | null {
  if (!row?.reason) return null;
  const { id, state, dueAt, step } = row;
  return {
    id,
    reason: row.reason,
    state: state === "working" ? "running" : state,
    ...(dueAt && state !== "working" ? { until: dueAt.getTime() } : {}),
    by: personId(row.userId),
    ...(state === "uncertain" && step ? { step } : {}),
  };
}

export class CarryOnDesk {
  private readonly chats = new Map<string, Chat>();
  private readonly listeners = new Map<string, Set<(carry: CarryOn | null) => void>>();
  private running = false;
  private loaded: Promise<void> = Promise.resolve();

  constructor(private readonly sources: CarryOnSources) {}

  private now(): number {
    return this.sources.now?.() ?? Date.now();
  }

  /** Takes up what the last run of the server left. Until then the desk keeps no turn. */
  start(): Promise<void> {
    if (this.running) return this.loaded;
    this.running = true;
    this.loaded = this.load();
    return this.loaded;
  }

  private async load(): Promise<void> {
    for (const row of await this.sources.db.select().from(carryOn)) {
      const chat = this.chat(row);
      // A turn that began while the rows were read.
      if (chat.row) continue;
      chat.row = row;
      if (row.state === "waiting") this.arm(chat);
      if (row.state === "waiting" || row.state === "working") this.listen(chat);
      this.tell(chat);
    }
  }

  stop(): void {
    this.running = false;
    for (const chat of this.chats.values()) {
      this.rest(chat);
      chat.following?.done.abort();
    }
    this.chats.clear();
  }

  /** What the chat shows now. */
  current(place: ChatPlace): CarryOn | null {
    return shown(this.chats.get(chatKey(place))?.row ?? null);
  }

  /** Hears what the chat shows each time it changes; returns the stop. */
  subscribe(place: ChatPlace, listener: (carry: CarryOn | null) => void): () => void {
    const key = chatKey(place);
    const set = this.listeners.get(key) ?? new Set();
    this.listeners.set(key, set);
    set.add(listener);
    return () => {
      set.delete(listener);
      if (set.size === 0) this.listeners.delete(key);
    };
  }

  /**
   * A person's message is about to go to the chat: it takes the place of a reply that waits, and the
   * turn it starts is followed. `call`: said on a call, whose turns never go on by themselves.
   */
  async wrote(place: ChatPlace, { call = false }: { call?: boolean } = {}): Promise<void> {
    if (!this.running) return;
    // A wait not read yet would outlive the message that replaces it.
    await this.loaded.catch(() => undefined);
    const chat = this.chat(place);
    chat.call = call;
    // A call cuts into the turn that runs; until it ended, a kept one is still followed.
    if (chat.row && (chat.row.state !== "working" || chat.sent || (call && chat.turn !== "kept")))
      await this.drop(chat);
    if (call && !chat.row) return this.forget(chat);
    const { ready } = this.listen(chat);
    await Promise.race([ready, pause(READY_MS, undefined, { ref: false })]);
    if (!chat.row) this.linger(chat);
  }

  /**
   * The server is about to start a turn in the person's name, which is kept from its start like the
   * one of their message. A reply that waits stays until that turn begins, so a send that fails
   * loses nothing.
   */
  async expects(place: ChatPlace): Promise<void> {
    if (!this.running) return;
    await this.loaded.catch(() => undefined);
    const chat = this.chat(place);
    if (chat.turn === null) chat.call = false;
    const { ready } = this.listen(chat);
    await Promise.race([ready, pause(READY_MS, undefined, { ref: false })]);
    if (!chat.row) this.linger(chat);
  }

  /**
   * A person has the reply go on: at once, or when its limit ends while that is still ahead and not
   * `now`. False when it is not `id` that waits there any more, or the Bot may not work now.
   */
  async goOn(place: ChatPlace, id: string, now = false): Promise<boolean> {
    const chat = this.chats.get(chatKey(place));
    const row = chat?.row;
    if (!chat || !row || row.id !== id || row.state === "working") return false;
    const ends = row.reason === "limit" && row.dueAt ? row.dueAt.getTime() : 0;
    if (now || ends <= this.now()) return this.begin(chat, true);
    // Another device may have asked for the same a moment ago; the reply waits already then.
    if (row.state !== "offered") return true;
    const dueAt = new Date(ends + randomInt(LATER_MS[0], LATER_MS[1]));
    await this.change(chat, { state: "waiting", attempts: 0, dueAt });
    this.arm(chat);
    return true;
  }

  /** Ends the wait; the message stays as it is. False when `id` waits there no more. */
  async end(place: ChatPlace, id: string): Promise<boolean> {
    const chat = this.chats.get(chatKey(place));
    if (!chat?.row || chat.row.id !== id || chat.row.state === "working") return false;
    await this.drop(chat);
    this.forget(chat);
    return true;
  }

  /** The chat was deleted, so nothing goes on there and no roster says that it will. */
  async removed(place: ChatPlace): Promise<void> {
    const chat = this.chats.get(chatKey(place));
    if (!chat) return;
    await this.drop(chat);
    this.forget(chat);
  }

  private chat(place: ChatPlace): Chat {
    const key = chatKey(place);
    let chat = this.chats.get(key);
    if (!chat) {
      const { botId, topic } = place;
      chat = {
        key,
        botId,
        topic,
        row: null,
        turn: null,
        sent: false,
        call: false,
        step: null,
        following: null,
        timer: null,
        again: 0,
      };
      this.chats.set(key, chat);
    }
    return chat;
  }

  private tell(chat: Chat): void {
    const { row } = chat;
    setWait(
      this.sources.db,
      chat.key,
      row?.state === "waiting" && row.reason === "limit" && row.dueAt
        ? { userId: row.userId, botId: row.botId, until: row.dueAt.getTime() }
        : null,
    );
    const carry = shown(row);
    for (const listener of this.listeners.get(chat.key) ?? []) listener(carry);
  }

  /** Changes the turn kept; memory first, so nothing that runs meanwhile sees the old one. */
  private async change(chat: Chat, change: Partial<Row>): Promise<void> {
    if (!chat.row) return;
    const stored = this.note(chat, change);
    this.tell(chat);
    await stored;
  }

  /** Changes what no chat shows of the turn kept. */
  private async note(chat: Chat, change: Partial<Row>): Promise<void> {
    if (!chat.row) return;
    chat.row = { ...chat.row, ...change };
    await this.sources.db.update(carryOn).set(change).where(eq(carryOn.id, chat.row.id));
  }

  private async drop(chat: Chat): Promise<void> {
    const { row } = chat;
    if (!row) return;
    chat.row = null;
    chat.sent = false;
    chat.again = 0;
    this.rest(chat);
    this.tell(chat);
    await this.sources.db.delete(carryOn).where(eq(carryOn.id, row.id));
  }

  /** Keeps the turn a person's message just started. */
  private async keep(chat: Chat, userId: string): Promise<void> {
    this.rest(chat);
    chat.sent = false;
    chat.again = 0;
    const row: Row = {
      chat: chat.key,
      id: newId(),
      botId: chat.botId,
      topic: chat.topic,
      userId,
      state: "working",
      reason: null,
      attempts: 0,
      movedAt: new Date(this.now()),
      dueAt: null,
      step: null,
      cut: null,
    };
    const before = chat.row;
    chat.row = row;
    if (before) this.tell(chat);
    const { chat: _key, ...rest } = row;
    await this.sources.db
      .insert(carryOn)
      .values(row)
      .onConflictDoUpdate({ target: carryOn.chat, set: rest });
  }

  private rest(chat: Chat): void {
    if (chat.timer) clearTimeout(chat.timer);
    chat.timer = null;
  }

  private after(chat: Chat, ms: number, then: () => unknown): void {
    this.rest(chat);
    chat.timer = setTimeout(() => {
      chat.timer = null;
      if (this.running) void Promise.resolve(then()).catch(() => undefined);
    }, ms);
    chat.timer.unref();
  }

  /** Waits for the moment the reply goes on. */
  private arm(chat: Chat): void {
    const due = chat.row?.dueAt?.getTime() ?? this.now();
    const left = due - this.now();
    if (left <= 0) this.after(chat, 0, () => this.begin(chat));
    else this.after(chat, Math.min(left, NAP_MS), () => this.arm(chat));
  }

  private linger(chat: Chat): void {
    this.after(chat, LINGER_MS, () => {
      if (chat.row?.state !== "working" && chat.row?.state !== "waiting") this.forget(chat);
    });
  }

  /** Stops following a chat; one with nothing kept is forgotten. */
  private forget(chat: Chat): void {
    chat.following?.done.abort();
    chat.following = null;
    chat.turn = null;
    if (chat.row) return;
    this.rest(chat);
    this.chats.delete(chat.key);
  }

  /**
   * Goes on with the reply. By itself, what holds it back is asked again or left to a person; a
   * person who asks (`asked`) is told instead, and gets every automatic attempt back.
   */
  private async begin(chat: Chat, asked = false): Promise<boolean> {
    const id = chat.row?.id;
    if (!chat.row || !id) return false;
    const waits = () => chat.row?.id === id && chat.row.state !== "working";
    const may = await this.sources.may(chat.row).catch(() => null);
    if (!waits()) return false;
    if (may === "gone") {
      await this.drop(chat);
      this.forget(chat);
      return false;
    }
    const heard =
      may === "go" &&
      (await Promise.race([
        this.listen(chat).ready.then(() => true),
        pause(HEARD_MS, false, { ref: false }),
      ]));
    if (!waits()) return false;
    if (!heard) {
      if (asked) return false;
      if (may === "held" || (chat.again += 1) > AGAIN_TIMES) {
        await this.change(chat, { state: "offered", dueAt: null });
        this.linger(chat);
      } else this.after(chat, AGAIN_MS, () => this.begin(chat));
      return false;
    }
    if (chat.turn !== null) {
      if (!asked) this.after(chat, AGAIN_MS, () => this.begin(chat));
      return false;
    }
    const attempts = asked ? 0 : (chat.row?.attempts ?? 0) + 1;
    chat.again = 0;
    chat.sent = true;
    const movedAt = new Date(this.now());
    const { step } = chat.row;
    await this.change(chat, { state: "working", attempts, dueAt: null, movedAt, step: null });
    const { row } = chat;
    // A message the person sent meanwhile took this turn's place.
    if (!row || row.id !== id || !chat.sent) return false;
    this.after(chat, START_MS, () => this.unsent(chat, id));
    try {
      await this.sources.send(row, carryNote(row.reason ?? "limit", step));
      return true;
    } catch {
      await this.unsent(chat, id);
      return false;
    }
  }

  /** The turn sent did not begin. It may still have reached Hermes, so only a person sends another. */
  private async unsent(chat: Chat, id: string): Promise<void> {
    if (chat.row?.id !== id || !chat.sent) return;
    chat.sent = false;
    await this.change(chat, { state: "offered", dueAt: null });
    this.linger(chat);
  }

  private listen(chat: Chat): { done: AbortController; ready: Promise<void> } {
    if (chat.following) return chat.following;
    const done = new AbortController();
    const ready = Promise.withResolvers<void>();
    chat.following = { done, ready: ready.promise };
    void this.follow(chat, done.signal, ready.resolve);
    return chat.following;
  }

  private async follow(chat: Chat, signal: AbortSignal, ready: () => void): Promise<void> {
    signal.addEventListener("abort", ready, { once: true });
    let heardAt = this.now();
    let failures = 0;
    while (!signal.aborted) {
      try {
        let replay = false;
        for await (const event of this.sources.follow(chat, signal)) {
          if (signal.aborted) return;
          heardAt = this.now();
          failures = 0;
          if (chat.turn === "kept") await this.moved(chat, event);
          if (event.type === "sync") {
            replay = event.running;
            if (!event.running) {
              chat.turn = null;
              ready();
              if (chat.row?.state === "working" && !chat.sent) this.look(chat);
            }
          } else if (event.type === "turn.start") {
            await this.started(chat, event, replay);
            replay = false;
            ready();
          } else if (event.type === "turn.end") await this.ended(chat, event);
        }
      } catch {
        // The Bot or its computer is out of reach; the pause below tries again.
        failures += 1;
      }
      if (chat.row?.state === "working" && this.now() - heardAt > DAY_MS) {
        await this.drop(chat).catch(() => undefined);
        return this.forget(chat);
      }
      const wait = Math.min(RECONNECT_MS * 2 ** Math.min(failures, 5), NAP_MS);
      await pause(wait, undefined, { signal, ref: false }).catch(() => undefined);
    }
  }

  /** Keeps when the Bot was last seen at work and the last step that may have reached outside. */
  private async moved(chat: Chat, event: ChatEvent): Promise<void> {
    const { row } = chat;
    if (row?.state !== "working") return;
    if (event.type === "step.start") {
      const outside = mayReachOutside(event);
      // A step beside an outward one that still runs does not make that one certain.
      if (outside || (row.step && chat.step === null))
        await this.note(chat, { step: outside ? carryStep(event) : null });
      if (outside) chat.step = event.id;
    } else if (event.type === "step.end" && event.id === chat.step) chat.step = null;
    // A turn found gone after a reconnect ends then, long after the Bot last worked on it.
    const working =
      WORK.has(event.type) || (event.type === "turn.end" && event.status === "interrupted");
    if (working && this.now() - row.movedAt.getTime() > MOVED_MS)
      await this.note(chat, { movedAt: new Date(this.now()) });
  }

  /**
   * The chat rests while its turn is kept as working: it ended where nobody saw how, or was
   * `stopped`. The stored history says which, once Hermes is back and has closed the turn.
   */
  private look(chat: Chat, stopped = false, round = 0, since = this.now()): void {
    const id = chat.row?.id;
    // Nothing goes on while this is open, so the chat says nothing of the kind.
    if (chat.row?.reason) void this.change(chat, { reason: null }).catch(() => undefined);
    this.after(chat, LOOKS_MS[Math.min(round, LOOKS_MS.length - 1)] ?? 0, async () => {
      const waits = () => chat.row?.id === id && chat.row?.state === "working" && !chat.sent;
      if (!waits()) return;
      const ending = await this.sources.ending(chat).catch(() => null);
      const { row } = chat;
      if (!row || !waits()) return;
      if (ending?.kind === "cut" && (ending.restarted || !stopped)) {
        const newer = ending.id !== row.cut && ending.at >= row.movedAt.getTime() - SLACK_MS;
        if (newer) return this.cutOff(chat, ending);
      }
      const over =
        (stopped && ending !== null && (ending.kind !== "open" || round > 1)) ||
        (ending?.kind === "ended" && round > 0);
      if (over || this.now() - since > RECENT_MS) {
        await this.drop(chat);
        this.linger(chat);
      } else this.look(chat, stopped, round + 1, since);
    });
  }

  /** A restart cut the turn off. */
  private async cutOff(chat: Chat, ending: Extract<Ending, { kind: "cut" }>): Promise<void> {
    const { row } = chat;
    if (!row) return;
    const step = row.step ?? ending.step;
    const cut = { reason: "restart", cut: ending.id, step, dueAt: null } as const;
    if (
      !step &&
      row.attempts < RESTART_ATTEMPTS &&
      this.now() - row.movedAt.getTime() < RECENT_MS
    ) {
      const dueAt = new Date(this.now() + RESUME_MS);
      await this.change(chat, { ...cut, state: "waiting", dueAt });
      this.arm(chat);
      return;
    }
    const state = step ? "uncertain" : row.attempts < RESTART_ATTEMPTS ? "offered" : "gaveUp";
    await this.change(chat, { ...cut, state });
    this.linger(chat);
  }

  private async started(
    chat: Chat,
    event: Extract<ChatEvent, { type: "turn.start" }>,
    replay: boolean,
  ): Promise<void> {
    if (replay && chat.turn !== null) return;
    chat.step = null;
    if (event.origin) {
      chat.turn = "other";
      return;
    }
    if (chat.sent || (replay && chat.row?.state === "working")) {
      chat.sent = false;
      this.rest(chat);
      chat.again = 0;
      chat.turn = "kept";
      return;
    }
    const userId = personOf(event.by?.id);
    chat.turn = userId && !chat.call ? "kept" : "other";
    if (!userId) return;
    if (!chat.call) return this.keep(chat, userId);
    // What was said on a call takes the place of the reply it cut into.
    await this.drop(chat);
    this.linger(chat);
  }

  private async ended(chat: Chat, event: Extract<ChatEvent, { type: "turn.end" }>): Promise<void> {
    // The Bot's reply may have had no reader whose stream keeps which model wrote it.
    void keepBackupReply(this.sources.db, chat, event).catch(() => undefined);
    const kept = chat.turn === "kept";
    chat.turn = null;
    const { row } = chat;
    if (!kept || row?.state !== "working") return;
    const unseen = event.status === "complete" && !event.text && event.assistantRowId == null;
    if (event.status === "interrupted" || unseen)
      return this.look(chat, event.status === "interrupted");
    const ends = failureFix(event.failure) === "limit" ? event.failure?.resetsAt : undefined;
    if (event.status !== "error" || ends === undefined || ends <= this.now()) {
      await this.drop(chat);
      this.linger(chat);
      return;
    }
    // The chat stays followed: a message already in Hermes's queue starts its turn right after this.
    if (row.attempts < LIMIT_ATTEMPTS && ends - this.now() <= DAY_MS) {
      const dueAt = new Date(ends + randomInt(LATER_MS[0], LATER_MS[1]));
      await this.change(chat, { state: "waiting", reason: "limit", dueAt, step: null });
      this.arm(chat);
      return;
    }
    await this.change(
      chat,
      row.attempts < LIMIT_ATTEMPTS
        ? { state: "offered", reason: "limit", dueAt: new Date(ends) }
        : { state: "gaveUp", reason: "limit", dueAt: null },
    );
    this.linger(chat);
  }
}
