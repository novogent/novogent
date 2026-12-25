import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { chatWait, type WaitCondition } from "@novogent/db/schema/chat-waits";
import { and, asc, count, desc, eq, isNotNull, isNull, lt, or } from "drizzle-orm";

import { WAIT_DEFAULT_MS, WAIT_MAX_MS, WAITS_MAX, type EndedWait } from "../schemas/waits";
import type { WaitEnd } from "../schemas/wait-end";
import { waitNote } from "./note";

const MINUTE = 60_000;
/** A page is asked less often than Novogent's own records, because it is somebody else's server. */
const PAGE_EVERY_MS = 5 * MINUTE;
/** Tries to go on with the chat before the wait counts as failed; the pause between them doubles. */
const TRIES_MAX = 6;
/** How long a paused workspace or a spent budget may keep a wait that is over from going on. */
const HELD_MAX_MS = 24 * 60 * MINUTE;
const KEPT_MS = 30 * 86_400_000;
const ENDED_SHOWN = 20;

export type WaitRow = typeof chatWait.$inferSelect;
export interface WaitPlace {
  botId: string;
  topic: string | null;
}
/** `gone`: it can no longer happen. A look that throws says nothing about it. */
export type Looked = "met" | "not" | "gone";

export class WaitNotFound extends Error {}
export class TooManyWaits extends Error {}
/** What it should wait for cannot be read now, so nothing could tell when it happens. */
export class WaitUnread extends Error {}
/** The time given is past or more than seven days on. */
export class WaitTimeRefused extends Error {}

export interface WaitSources {
  db: Database;
  /** Looks at the condition with the rights the person has now. Uses no model. */
  look(userId: string, condition: Exclude<WaitCondition, { kind: "time" }>): Promise<Looked>;
  /** Whether the Bot may go on for the person now; see `CarryOnSources.may`. */
  may(turn: WaitPlace & { userId: string }): Promise<"go" | "held" | "gone">;
  /** Whether the chat's newest messages already hold the turn that tells of this wait. */
  told(place: WaitPlace, id: string): Promise<boolean>;
  send(turn: WaitPlace & { userId: string }, text: string): Promise<void>;
  now?: () => number;
  log?: (line: string) => void;
}

const inChat = ({ botId, topic }: WaitPlace) =>
  and(
    eq(chatWait.botId, botId),
    topic === null ? isNull(chatWait.topic) : eq(chatWait.topic, topic),
  );

/**
 * What the Bots wait for in their chats. It looks once a minute without a model, and starts one
 * turn in the chat when the thing happened or its time is up. A wait then leaves the list.
 */
export class WaitDesk {
  private readonly db: Database;
  private readonly now: () => number;
  private readonly listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;
  private looking: Promise<void> | null = null;

  constructor(private readonly sources: WaitSources) {
    this.db = sources.db;
    this.now = sources.now ?? Date.now;
  }

  /** Calls `listener` when any wait changed. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  start(): void {
    this.stopped = false;
    this.next(0);
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await this.looking;
  }

  /** The chat's open waits, the next deadline first, and those that failed and nobody closed. */
  async list(place: WaitPlace): Promise<{ open: WaitRow[]; ended: EndedWait[] }> {
    const [open, ended] = await Promise.all([
      this.db
        .select()
        .from(chatWait)
        .where(
          and(
            inChat(place),
            or(isNull(chatWait.endedAt), and(eq(chatWait.end, "failed"), isNull(chatWait.endedBy))),
          ),
        )
        .orderBy(asc(chatWait.until)),
      this.db
        .select({
          id: chatWait.id,
          label: chatWait.label,
          end: chatWait.end,
          at: chatWait.endedAt,
          by: user.name,
        })
        .from(chatWait)
        .leftJoin(user, eq(user.id, chatWait.endedBy))
        .where(and(inChat(place), isNotNull(chatWait.endedAt)))
        .orderBy(desc(chatWait.endedAt))
        .limit(ENDED_SHOWN),
    ]);
    return {
      open,
      ended: ended.flatMap(({ end, at, ...rest }) =>
        end && at ? [{ ...rest, end, at: at.getTime() }] : [],
      ),
    };
  }

  /** Keeps a wait, or answers null when what it waits for already holds. */
  async set(
    turn: WaitPlace & { userId: string },
    given: { condition: WaitCondition; label: string; next: string; until?: number },
  ): Promise<WaitRow | null> {
    const { condition, label, next } = given;
    const until = this.timeOf(given.until ?? this.now() + WAIT_DEFAULT_MS);
    if (condition.kind !== "time") {
      const looked = await this.sources.look(turn.userId, condition).catch((error: unknown) => {
        throw new WaitUnread(condition.kind, { cause: error });
      });
      if (looked === "gone") throw new WaitNotFound(condition.kind);
      if (looked === "met") return null;
    }
    const row = await this.db.transaction(
      async (tx) => {
        const [held] = await tx
          .select({ open: count() })
          .from(chatWait)
          .where(and(eq(chatWait.botId, turn.botId), isNull(chatWait.endedAt)));
        if ((held?.open ?? 0) >= WAITS_MAX) throw new TooManyWaits();
        const now = new Date(this.now());
        const { botId, topic, userId } = turn;
        const [made] = await tx
          .insert(chatWait)
          .values({
            id: randomBytes(12).toString("base64url"),
            botId,
            topic,
            userId,
            condition,
            label,
            next,
            until,
            createdAt: now,
            lookedAt: now,
          })
          .returning();
        return made;
      },
      { behavior: "immediate" },
    );
    if (!row) throw new Error("The wait was not kept");
    this.changed();
    return row;
  }

  /** The wait of this chat by its id, over or not. */
  async one(place: WaitPlace, id: string): Promise<WaitRow> {
    const [row] = await this.db
      .select()
      .from(chatWait)
      .where(and(eq(chatWait.id, id), inChat(place)));
    if (!row) throw new WaitNotFound(id);
    return row;
  }

  /** Another deadline; for a wait on a time, another time. */
  async move(id: string, until: number): Promise<WaitRow> {
    return this.put(
      { until: this.timeOf(until) },
      and(eq(chatWait.id, id), isNull(chatWait.endedAt), isNull(chatWait.due)),
      id,
    );
  }

  /** Ends the wait for good; one that failed is only put out of sight, with who did it. */
  async cancel(id: string, by: string): Promise<void> {
    const failed = await this.db
      .update(chatWait)
      .set({ endedBy: by })
      .where(and(eq(chatWait.id, id), eq(chatWait.end, "failed")))
      .returning({ id: chatWait.id });
    if (failed.length > 0) return this.changed();
    await this.put(
      { end: "canceled", endedAt: new Date(this.now()), endedBy: by },
      and(eq(chatWait.id, id), isNull(chatWait.endedAt)),
      id,
    );
  }

  /** Takes a cancel back; past its deadline the wait then ends with the next look. */
  async restore(id: string): Promise<void> {
    const [row] = await this.db
      .update(chatWait)
      .set({ end: null, endedAt: null, endedBy: null, due: null, attempts: 0 })
      .where(and(eq(chatWait.id, id), eq(chatWait.end, "canceled")))
      .returning();
    if (!row) throw new WaitNotFound(id);
    this.changed();
  }

  private timeOf(until: number): Date {
    const now = this.now();
    if (!(until > now) || until - now > WAIT_MAX_MS + MINUTE) throw new WaitTimeRefused();
    return new Date(until);
  }

  private async put(
    values: Partial<typeof chatWait.$inferInsert>,
    where: ReturnType<typeof and>,
    id: string,
  ): Promise<WaitRow> {
    const [row] = await this.db.update(chatWait).set(values).where(where).returning();
    if (!row) throw new WaitNotFound(id);
    this.changed();
    return row;
  }

  private next(after: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      this.looking = this.look()
        .catch((error: unknown) =>
          this.sources.log?.(`waits: they were not looked at (${String(error)})`),
        )
        .finally(() => {
          this.looking = null;
          this.next(MINUTE);
        });
    }, after);
    this.timer.unref?.();
  }

  /** Looks at every open wait once and goes on with the chats of those that are over. */
  async look(): Promise<void> {
    await this.db.delete(chatWait).where(lt(chatWait.endedAt, new Date(this.now() - KEPT_MS)));
    const rows = await this.db
      .select()
      .from(chatWait)
      .where(isNull(chatWait.endedAt))
      .orderBy(asc(chatWait.until));
    await Promise.all(
      rows.map((row) =>
        this.step(row).catch((error: unknown) =>
          this.sources.log?.(`waits: one was not looked at (${String(error)})`),
        ),
      ),
    );
  }

  private async step(row: WaitRow): Promise<void> {
    const due = row.due ? row : await this.judge(row);
    if (due) await this.goOn(due);
  }

  /** Marks the wait as over when it is, so a restart goes on from there. */
  private async judge(row: WaitRow): Promise<WaitRow | null> {
    const { condition } = row;
    const now = this.now();
    const up = now >= row.until.getTime();
    let due: "met" | "deadline" | null = up ? "deadline" : null;
    let read = false;
    if (condition.kind === "time") due = up ? "met" : null;
    else if (
      up ||
      condition.kind !== "page" ||
      now - (row.lookedAt?.getTime() ?? 0) >= PAGE_EVERY_MS
    ) {
      read = true;
      const looked = await this.sources.look(row.userId, condition).catch(() => "not" as const);
      if (looked === "met") due = "met";
      else if (looked === "gone") due = "deadline";
    }
    if (!due && !read) return null;
    // The deadline may have been moved, or the wait canceled, while it was looked at.
    const [next] = await this.db
      .update(chatWait)
      .set(due ? { due, lookedAt: null } : { lookedAt: new Date(now) })
      .where(and(eq(chatWait.id, row.id), isNull(chatWait.endedAt), eq(chatWait.until, row.until)))
      .returning();
    if (!next || !due) return null;
    this.changed();
    return next;
  }

  private async goOn(row: WaitRow): Promise<void> {
    const { id, attempts, lookedAt, until } = row;
    const now = this.now();
    // Once it is due, `lookedAt` is the last try to go on.
    if (attempts > 0 && lookedAt && now - lookedAt.getTime() < 2 ** (attempts - 1) * MINUTE) return;
    const [claimed] = await this.db
      .update(chatWait)
      .set({ attempts: attempts + 1, lookedAt: new Date(now) })
      .where(and(eq(chatWait.id, id), isNull(chatWait.endedAt), eq(chatWait.attempts, attempts)))
      .returning();
    if (!claimed) return;
    // Nothing but a target that is gone ends a wait before its deadline without being met.
    const outcome: WaitEnd["outcome"] =
      row.due === "met" ? "met" : now < until.getTime() ? "gone" : "deadline";
    const turn = { botId: row.botId, topic: row.topic, userId: row.userId };
    try {
      const may = await this.sources.may(turn);
      if (may === "gone") return await this.end(id, "gone");
      if (may === "held") {
        if (now - until.getTime() > HELD_MAX_MS) return await this.end(id, "failed");
        await this.db.update(chatWait).set({ attempts }).where(eq(chatWait.id, id));
        return;
      }
      // A try that broke off may have reached the chat, and it goes on only once.
      if (attempts === 0 || !(await this.sources.told(turn, id)))
        await this.sources.send(turn, waitNote(row, outcome));
      await this.end(id, outcome);
    } catch (error) {
      this.sources.log?.(`waits: a chat did not go on (${String(error)})`);
      if (attempts + 1 >= TRIES_MAX) await this.end(id, "failed");
    }
  }

  private async end(id: string, end: NonNullable<WaitRow["end"]>): Promise<void> {
    await this.db
      .update(chatWait)
      .set({ end, endedAt: new Date(this.now()) })
      .where(and(eq(chatWait.id, id), isNull(chatWait.endedAt)));
    this.changed();
  }

  private changed(): void {
    for (const listener of this.listeners) listener();
  }
}
