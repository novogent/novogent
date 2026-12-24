import type { CompanySource } from "../company/installations";
import { runMessage } from "../company/chat-dispatch";
import { BindingError } from "../company/bindings";
import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { userAppearance } from "@novogent/db/schema/appearance";
import { openAccount } from "@novogent/auth/people";
import { user } from "@novogent/db/schema/auth";
import { LOOKOUT_STATES, lookoutNote } from "@novogent/db/schema/lookout";

import { and, desc, eq, inArray, isNull } from "drizzle-orm";

import type { ChatEvent } from "../schemas/chat";
import type { LookoutAnswer, LookoutDepth, LookoutNote, LookoutTag } from "../schemas/lookout";
import { checkPrompt, explainPrompt, readCheck, readExplanation } from "./prompts";

// The lookout follows each chat a person opened. When a longer piece of work for that person ends,
// it asks the chat's own agent, as a side question, whether the work holds one thing the person
// would be sorry to miss, and shows the note to that person alone. What they answer, and what they
// let pass, decides how often the next check runs for them and what it leaves out.

/** A turn with this many finished steps is longer work. */
const MIN_STEPS = 3;
/** So is one that ran this long. */
const MIN_WORK_MS = 60_000;
/** Two checks of one chat stand at least this far apart. */
const CHECK_GAP_MS = 10 * 60_000;
/** Two notes for one person stand at least this far apart, doubled for each unused note in a row. */
const SHOW_GAP_MS = 20 * 60_000;
const SHOW_GAP_MAX_MS = 4 * 60 * 60_000;
/** A note still unanswered after this many of the person's messages in its chat stops showing. */
const IGNORED_AFTER = 2;
/** A note shows for a day at most. */
const NOTE_SHOWS_MS = 24 * 60 * 60_000;
/** The person's notes the check reads to leave out what they know or saw. */
const HISTORY = 40;

type State = (typeof LOOKOUT_STATES)[number];
/** The states of a note that still shows. */
const SHOWING: State[] = ["open", "explained"];
/** A note the person let go by without using it. */
const UNUSED = new Set<State>(["ignored", "replaced", "dismissed"]);

const newId = () => randomBytes(12).toString("base64url");
const chatKey = (botId: string, topic: string | null) => (topic ? `${botId}/${topic}` : botId);
const topicIs = (topic: string | null) =>
  topic === null ? isNull(lookoutNote.topic) : eq(lookoutNote.topic, topic);

/** A note the person may not use: not theirs, not in this chat, or no longer showing. */
export class NoSuchNote extends Error {}

/** What the lookout needs from the server. */
export interface LookoutSources {
  db: Database;
  /** Asks a chat's own agent a side question; null when it gave no answer. */
  ask(botId: string, topic: string | null, text: string): Promise<string | null>;
  now?: () => number;
}

/** The parts of a chat's live view the lookout reads. */
export interface LookoutLive {
  observe(observer: (event: ChatEvent) => void): () => void;
}

interface Turn {
  /** `person:<user id>` of the person the turn answers; null for any other turn. */
  by: string | null;
  at: number;
  steps: number;
}

type Row = typeof lookoutNote.$inferSelect;

const toNote = (row: Row): LookoutNote => ({
  id: row.id,
  tag: row.tag,
  learn: row.learn,
  title: row.title,
  explanation: row.explanation,
  opened: row.state === "explained",
  at: row.at.getTime(),
});

export class LookoutDesk {
  private readonly followed = new Set<string>();
  /** Chats with a check running now. */
  private readonly checking = new Set<string>();
  private readonly checkedAt = new Map<string, number>();
  private readonly listeners = new Map<string, Set<(note: LookoutNote | null) => void>>();

  constructor(private readonly sources: LookoutSources) {}

  private now(): number {
    return this.sources.now?.() ?? Date.now();
  }

  /** Follows a chat's turns for the server's lifetime; a chat followed already is left as it is. */
  follow(botId: string, topic: string | null, live: LookoutLive): void {
    const key = chatKey(botId, topic);
    if (this.followed.has(key)) return;
    this.followed.add(key);
    live.observe(this.observeTurn(botId, topic));
  }

  observeTurn(botId: string, topic: string | null) {
    let turn: Turn | null = null;
    return (event: ChatEvent) => {
      if (event.type === "turn.start") turn = { by: event.by?.id ?? null, at: event.at, steps: 0 };
      else if (event.type === "step.end" && turn) turn.steps += 1;
      else if (event.type === "turn.end") {
        const ended = turn;
        turn = null;
        if (ended && event.status === "complete")
          void this.afterWork(botId, topic, ended).catch(() => undefined);
      }
    };
  }

  /** Hears the person's note in a chat change: a new note, or null when none shows any more. */
  subscribe(
    botId: string,
    topic: string | null,
    userId: string,
    listener: (note: LookoutNote | null) => void,
  ): () => void {
    const key = `${chatKey(botId, topic)}\n${userId}`;
    let set = this.listeners.get(key);
    if (!set) {
      set = new Set();
      this.listeners.set(key, set);
    }
    set.add(listener);
    return () => {
      set.delete(listener);
      if (set.size === 0) this.listeners.delete(key);
    };
  }

  private publish(botId: string, topic: string | null, userId: string, note: LookoutNote | null) {
    for (const listener of this.listeners.get(`${chatKey(botId, topic)}\n${userId}`) ?? [])
      listener(note);
  }

  /** The note that shows the person beside a chat now, if any. */
  async current(userId: string, botId: string, topic: string | null): Promise<LookoutNote | null> {
    const [row] = await this.sources.db
      .select()
      .from(lookoutNote)
      .where(
        and(
          eq(lookoutNote.userId, userId),
          eq(lookoutNote.botId, botId),
          topicIs(topic),
          inArray(lookoutNote.state, SHOWING),
        ),
      )
      .orderBy(desc(lookoutNote.at))
      .limit(1);
    return row && this.now() - row.at.getTime() < NOTE_SHOWS_MS ? toNote(row) : null;
  }

  /** Checks a finished turn when it was longer work for a person who has the lookout on. */
  async afterWork(botId: string, topic: string | null, turn: Turn): Promise<void> {
    const userId = turn.by?.startsWith("person:") ? turn.by.slice("person:".length) : null;
    if (!userId) return;
    const now = this.now();
    if (turn.steps < MIN_STEPS && now - turn.at < MIN_WORK_MS) return;
    const key = chatKey(botId, topic);
    if (this.checking.has(key) || now - (this.checkedAt.get(key) ?? 0) < CHECK_GAP_MS) return;
    const person = await this.person(userId);
    if (!person?.on) return;
    const history = await this.history(userId);
    // Another viewer can finish the same turn while this one reads the person's history.
    if (
      !due(history, now) ||
      this.checking.has(key) ||
      now - (this.checkedAt.get(key) ?? 0) < CHECK_GAP_MS
    )
      return;
    this.checking.add(key);
    this.checkedAt.set(key, now);
    try {
      const answer = await this.sources.ask(
        botId,
        topic,
        checkPrompt({
          name: person.name,
          language: person.language,
          known: history.filter((row) => row.state === "known").map((row) => row.learn),
          offered: history.map((row) => row.learn),
          irrelevant: history.filter((row) => row.state === "not_relevant").map((row) => row.learn),
        }),
      );
      const found = answer ? readCheck(answer) : null;
      if (!found) return;
      const note = await this.raise(userId, botId, topic, found);
      this.publish(botId, topic, userId, note);
    } finally {
      this.checking.delete(key);
    }
  }

  private async raise(
    userId: string,
    botId: string,
    topic: string | null,
    found: { learn: string; tag: LookoutTag; title: string; explanation: string },
  ): Promise<LookoutNote> {
    const id = newId();
    const at = new Date(this.now());
    await this.sources.db.transaction(async (tx) => {
      // A newer note takes the place of the one still showing in the chat.
      await tx
        .update(lookoutNote)
        .set({ state: "replaced", answeredAt: at })
        .where(
          and(
            eq(lookoutNote.userId, userId),
            eq(lookoutNote.botId, botId),
            topicIs(topic),
            inArray(lookoutNote.state, SHOWING),
          ),
        );
      await tx.insert(lookoutNote).values({ id, userId, botId, topic, ...found, at });
    });
    return { id, ...found, opened: false, at: at.getTime() };
  }

  /** The conversation the person's note stands beside; null for a note that is not theirs. */
  async chatOf(
    userId: string,
    noteId: string,
  ): Promise<{ botId: string; topic: string | null } | null> {
    const [row] = await this.sources.db
      .select({ botId: lookoutNote.botId, topic: lookoutNote.topic })
      .from(lookoutNote)
      .where(and(eq(lookoutNote.id, noteId), eq(lookoutNote.userId, userId)))
      .limit(1);
    return row ?? null;
  }

  /**
   * Records that the person opened the note to its explanation: it keeps showing, opened, and no
   * longer runs out through the messages they send past it.
   */
  async open(userId: string, noteId: string): Promise<LookoutNote> {
    return this.explained(userId, await this.showing(userId, noteId));
  }

  /** Rewrites the note's explanation at `depth` and shows it; null when the side call gave none. */
  async explain(userId: string, noteId: string, depth: LookoutDepth): Promise<LookoutNote | null> {
    const row = await this.showing(userId, noteId);
    const person = await this.person(userId);
    const answer = await this.sources.ask(
      row.botId,
      row.topic,
      explainPrompt({
        name: person?.name ?? "",
        language: person?.language ?? null,
        learn: row.learn,
        tag: row.tag,
        depth,
        shown: row.explanation,
      }),
    );
    const read = answer ? readExplanation(answer) : null;
    if (!read) return null;
    return this.explained(userId, row, read);
  }

  /** Marks a note still showing as explained, with `change`, and shows it in its chat. */
  private async explained(
    userId: string,
    row: Row,
    change: { title: string; explanation: string } | null = null,
  ): Promise<LookoutNote> {
    const [updated] = await this.sources.db
      .update(lookoutNote)
      .set({ ...change, state: "explained" })
      .where(and(eq(lookoutNote.id, row.id), inArray(lookoutNote.state, SHOWING)))
      .returning();
    if (!updated) throw new NoSuchNote();
    const note = toNote(updated);
    this.publish(row.botId, row.topic, userId, note);
    return note;
  }

  /** Records the person's answer; the note stops showing. */
  async answer(userId: string, noteId: string, answer: LookoutAnswer): Promise<void> {
    const row = await this.showing(userId, noteId);
    await this.sources.db
      .update(lookoutNote)
      .set({ state: answer, answeredAt: new Date(this.now()) })
      .where(eq(lookoutNote.id, row.id));
    this.publish(row.botId, row.topic, userId, null);
  }

  /**
   * Takes the note the person sends to the Bot with their message in a chat; a note still showing
   * stops showing. One that stopped while it sat in their message box still goes, since they read
   * it; refused only when it is not theirs or not this chat's.
   */
  async carry(userId: string, noteId: string, botId: string, topic: string | null): Promise<void> {
    const [row] = await this.sources.db
      .select()
      .from(lookoutNote)
      .where(and(eq(lookoutNote.id, noteId), eq(lookoutNote.userId, userId)));
    if (!row || row.botId !== botId || row.topic !== topic) throw new NoSuchNote();
    if (SHOWING.includes(row.state)) {
      await this.sources.db
        .update(lookoutNote)
        .set({ state: "asked", answeredAt: new Date(this.now()) })
        .where(eq(lookoutNote.id, row.id));
      this.publish(botId, topic, userId, null);
    }
  }

  /**
   * Counts a message the person sent in a chat past the note showing there unanswered; at
   * `IGNORED_AFTER` it stops showing, and counts as unused.
   */
  async passed(userId: string, botId: string, topic: string | null): Promise<void> {
    const [row] = await this.sources.db
      .select()
      .from(lookoutNote)
      .where(
        and(
          eq(lookoutNote.userId, userId),
          eq(lookoutNote.botId, botId),
          topicIs(topic),
          eq(lookoutNote.state, "open"),
        ),
      )
      .orderBy(desc(lookoutNote.at))
      .limit(1);
    if (!row) return;
    const passed = row.passed + 1;
    const ignored = passed >= IGNORED_AFTER;
    await this.sources.db
      .update(lookoutNote)
      .set({
        passed,
        ...(ignored ? { state: "ignored" as const, answeredAt: new Date(this.now()) } : {}),
      })
      .where(and(eq(lookoutNote.id, row.id), eq(lookoutNote.state, "open")));
    if (ignored) this.publish(botId, topic, userId, null);
  }

  private async showing(userId: string, noteId: string): Promise<Row> {
    const [row] = await this.sources.db
      .select()
      .from(lookoutNote)
      .where(and(eq(lookoutNote.id, noteId), eq(lookoutNote.userId, userId)));
    if (!row || !SHOWING.includes(row.state)) throw new NoSuchNote();
    return row;
  }

  private async person(
    userId: string,
  ): Promise<{ on: boolean; name: string; language: string | null } | null> {
    const [row] = await this.sources.db
      .select({
        name: user.name,
        on: userAppearance.lookout,
        language: userAppearance.language,
      })
      .from(user)
      .leftJoin(userAppearance, eq(userAppearance.userId, user.id))
      .where(and(eq(user.id, userId), openAccount));
    return row ? { on: row.on === true, name: row.name, language: row.language } : null;
  }

  /** The person's latest notes, newest first. */
  private history(userId: string): Promise<Row[]> {
    return this.sources.db
      .select()
      .from(lookoutNote)
      .where(eq(lookoutNote.userId, userId))
      .orderBy(desc(lookoutNote.at))
      .limit(HISTORY);
  }
}

/**
 * Whether the person may get another note now: the gap after their last one doubles for each note
 * in a row they let go by unused, so a person who reads none hears from the lookout rarely.
 */
function due(history: Row[], now: number): boolean {
  const last = history[0];
  if (!last) return true;
  let unused = 0;
  for (const row of history) {
    if (!UNUSED.has(row.state)) break;
    unused += 1;
  }
  const gap = Math.min(SHOW_GAP_MS * 2 ** unused, SHOW_GAP_MAX_MS);
  return now - last.at.getTime() >= gap;
}

const desks = new WeakMap<Database, LookoutDesk>();

export function lookoutDesk(source: CompanySource): LookoutDesk {
  const { db, hermes, installations } = source;
  let desk = desks.get(db);
  if (!desk) {
    desk = new LookoutDesk({
      db,
      ask: async (botId, topic, text) => {
        const result = await runMessage({ db, hermes, installations }, botId, {
          op: "lookout",
          topic,
          text,
        });
        if (result.op !== "lookout") throw new BindingError("mismatch");
        return result.text;
      },
    });
    desks.set(db, desk);
  }
  return desk;
}
