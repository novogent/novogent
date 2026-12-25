import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { chatWait, type WaitCondition } from "@novogent/db/schema/chat-waits";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  max,
  or,
  sql,
} from "drizzle-orm";

import {
  RETURNS_IN_A_ROW,
  RETURNS_MAX,
  WAIT_DEFAULT_MS,
  WAITS_MAX,
  waitMaxMs,
  type EndedWait,
  type WaitGiven,
} from "../schemas/waits";
import type { WaitEnd } from "../schemas/wait-end";
import { waitNote } from "./note";

const MINUTE = 60_000;
/** A page is asked less often than Novogent's own records, because it is somebody else's server. */
const PAGE_EVERY_MS = 5 * MINUTE;
/** Tries to go on with the chat before the wait counts as failed; the pause between them doubles. */
const TRIES_MAX = 6;
/** How long a paused workspace or a spent budget may keep a wait that is over from going on. */
const HELD_MAX_MS = 24 * 60 * MINUTE;
/** How late the Bot may still come back; after that nobody expects it any more. */
const LATE_MAX_MS = 60 * MINUTE;
/** How long the chat shows that a return was not needed. */
const NOT_NEEDED_SHOWN_MS = 60 * MINUTE;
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
/** The chat already has as many returns set as it may. */
export class TooManyReturns extends Error {}
/** A turn a wait started may not set this one: only a time, and only so many in a row. */
export class ChainRefused extends Error {}
/** What it should wait for cannot be read now, so nothing could tell when it happens. */
export class WaitUnread extends Error {}
/** The time given is past or too far on. */
export class WaitTimeRefused extends Error {}

/** Set by the server alone, for a teammate still at work when the turn that asked it went on. */
export type TeammateWait = Extract<WaitCondition, { kind: "teammate" }>;

export interface WaitSources {
  db: Database;
  /** Looks at the condition with the rights the person has now. Uses no model. */
  look(userId: string, condition: Exclude<WaitCondition, { kind: "time" }>): Promise<Looked>;
  /** A teammate's answer, for the turn that brings it; null when the person may not have it now. */
  answered(userId: string, condition: TeammateWait): Promise<string | null>;
  /** When a person last wrote in the chat, by the clock of the Bot's computer (ms); 0 for never. */
  written(place: WaitPlace): Promise<number>;
  /** Whether the Bot may go on for the person now; see `CarryOnSources.may`. */
  may(turn: WaitPlace & { userId: string }): Promise<"go" | "held" | "gone">;
  /** Counts the turn as one nobody starts; false while the owners' limit on those is reached. */
  admit(botId: string, id: string): Promise<boolean>;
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

/** A wait on nothing but its time, when the Bot comes back to the chat. */
const IS_RETURN = sql`json_extract(${chatWait.condition}, '$.kind') = 'time'`;

/**
 * What the Bots wait for in their chats, a time at which they come back included. It looks once a
 * minute without a model, and starts one turn in the chat when the thing happened or its time is
 * up. A wait then leaves the list.
 */
export class WaitDesk {
  private readonly db: Database;
  private readonly now: () => number;
  private readonly listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;
  private looking: Promise<void> | null = null;
  /** Something is due before the next minute, asked for while a look was under way. */
  private hurried = false;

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

  /**
   * The chat's open waits, the next deadline first, those that failed or were missed until somebody
   * closes them, and for an hour a return a person's message made needless.
   */
  async list(place: WaitPlace): Promise<{ open: WaitRow[]; ended: EndedWait[] }> {
    const [open, ended] = await Promise.all([
      this.db
        .select()
        .from(chatWait)
        .where(
          and(
            inChat(place),
            or(
              isNull(chatWait.endedAt),
              and(inArray(chatWait.end, ["failed", "missed"]), isNull(chatWait.endedBy)),
              and(
                eq(chatWait.end, "written"),
                isNull(chatWait.endedBy),
                gte(chatWait.endedAt, new Date(this.now() - NOT_NEEDED_SHOWN_MS)),
              ),
            ),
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

  /** Every wait of every chat that is not over, the next one first. */
  open(): Promise<WaitRow[]> {
    return this.db
      .select()
      .from(chatWait)
      .where(isNull(chatWait.endedAt))
      .orderBy(asc(chatWait.until));
  }

  /** The Bot's waits that ended since then (ms), the newest first. */
  endedSince(botId: string, since: number): Promise<WaitRow[]> {
    return this.db
      .select()
      .from(chatWait)
      .where(and(eq(chatWait.botId, botId), gte(chatWait.endedAt, new Date(since))))
      .orderBy(desc(chatWait.endedAt))
      .limit(ENDED_SHOWN);
  }

  /**
   * Keeps a wait, or answers null when what it waits for already holds. `after` is the wait that
   * started the turn it is set in, null in a person's turn.
   */
  async set(
    turn: WaitPlace & { userId: string },
    given: { condition: WaitGiven | TeammateWait; label: string; next: string; until?: number },
    after: string | null = null,
  ): Promise<WaitRow | null> {
    const { label, next } = given;
    const until = this.timeOf(given.until ?? this.now() + WAIT_DEFAULT_MS, given.condition.kind);
    const chain = after === null ? 0 : await this.chainAfter(turn, given.condition, after);
    const condition = await this.kept(turn, given.condition);
    // Whoever asked a teammate has just read that it is still at work.
    if (condition.kind !== "time" && condition.kind !== "teammate") {
      const looked = await this.sources.look(turn.userId, condition).catch((error: unknown) => {
        throw new WaitUnread(condition.kind, { cause: error });
      });
      if (looked === "gone") throw new WaitNotFound(condition.kind);
      if (looked === "met") return null;
    }
    const row = await this.db.transaction(
      async (tx) => {
        if (condition.kind === "teammate") {
          // The same question asked twice at once: its answer starts one turn.
          const [same] = await tx
            .select()
            .from(chatWait)
            .where(
              and(
                inChat(turn),
                sql`json_extract(${chatWait.condition}, '$.delivery.id') = ${condition.delivery.id}`,
              ),
            );
          if (same) return same;
        }
        const [held] = await tx
          .select({ open: count() })
          .from(chatWait)
          .where(and(eq(chatWait.botId, turn.botId), isNull(chatWait.endedAt)));
        if ((held?.open ?? 0) >= WAITS_MAX) throw new TooManyWaits();
        if (condition.kind === "time") {
          const [returns] = await tx
            .select({ open: count() })
            .from(chatWait)
            .where(and(inChat(turn), isNull(chatWait.endedAt), IS_RETURN));
          if ((returns?.open ?? 0) >= RETURNS_MAX) throw new TooManyReturns();
        }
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
            chain,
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

  /**
   * The place in the row of returns without a person's message. It counts every one set since the
   * wait that started this turn, so two set in one turn cannot double from then on.
   */
  private async chainAfter(
    place: WaitPlace,
    condition: Pick<WaitCondition, "kind">,
    after: string,
  ): Promise<number> {
    const [from] = await this.db
      .select()
      .from(chatWait)
      .where(and(eq(chatWait.id, after), inChat(place)));
    if (condition.kind !== "time" || from?.condition.kind !== "time") throw new ChainRefused();
    const [last] = await this.db
      .select({ chain: max(chatWait.chain) })
      .from(chatWait)
      .where(and(inChat(place), gte(chatWait.createdAt, from.createdAt)));
    const chain = (last?.chain ?? 0) + 1;
    if (chain >= RETURNS_IN_A_ROW) throw new ChainRefused();
    return chain;
  }

  private async kept(place: WaitPlace, given: WaitGiven | TeammateWait): Promise<WaitCondition> {
    if (given.kind !== "time") return given;
    if (!given.unlessWritten) return { kind: "time" };
    const after = await this.sources.written(place).catch((error: unknown) => {
      throw new WaitUnread(given.kind, { cause: error });
    });
    return { kind: "time", after };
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
    const [row] = await this.db.select().from(chatWait).where(eq(chatWait.id, id));
    if (!row) throw new WaitNotFound(id);
    return this.put(
      { until: this.timeOf(until, row.condition.kind) },
      and(eq(chatWait.id, id), isNull(chatWait.endedAt), isNull(chatWait.due)),
      id,
    );
  }

  /** Has the Bot come back now, whoever wrote meanwhile; also for a return that did not happen. */
  async bringBack(id: string): Promise<WaitRow> {
    const row = await this.put(
      {
        condition: { kind: "time" },
        until: new Date(this.now()),
        due: "met",
        attempts: 0,
        lookedAt: null,
        end: null,
        endedAt: null,
        endedBy: null,
      },
      and(
        eq(chatWait.id, id),
        IS_RETURN,
        or(
          and(isNull(chatWait.endedAt), isNull(chatWait.due)),
          and(inArray(chatWait.end, ["failed", "missed"]), isNull(chatWait.endedBy)),
        ),
      ),
      id,
    );
    this.hurry();
    return row;
  }

  /** Ends the wait for good; one that is over is only put out of sight, with who did it. */
  async cancel(id: string, by: string): Promise<void> {
    const over = await this.db
      .update(chatWait)
      .set({ endedBy: by })
      .where(and(eq(chatWait.id, id), inArray(chatWait.end, ["failed", "missed", "written"])))
      .returning({ id: chatWait.id });
    if (over.length > 0) return this.changed();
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

  private timeOf(until: number, kind: WaitCondition["kind"]): Date {
    const now = this.now();
    if (!(until > now) || until - now > waitMaxMs(kind) + MINUTE) throw new WaitTimeRefused(kind);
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

  private hurry(): void {
    if (this.looking) {
      this.hurried = true;
      return;
    }
    if (this.timer) clearTimeout(this.timer);
    this.next(0);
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
          this.next(this.hurried ? 0 : MINUTE);
          this.hurried = false;
        });
    }, after);
    this.timer.unref?.();
  }

  /** Looks at every open wait once and goes on with the chats of those that are over. */
  async look(): Promise<void> {
    await this.db.delete(chatWait).where(lt(chatWait.endedAt, new Date(this.now() - KEPT_MS)));
    const rows = await this.open();
    await Promise.all(
      rows.map((row) =>
        this.step(row).catch((error: unknown) =>
          this.sources.log?.(`waits: one was not looked at (${String(error)})`),
        ),
      ),
    );
  }

  private async step(row: WaitRow): Promise<void> {
    const { id, botId, topic, condition } = row;
    if (condition.kind === "time") {
      if (this.now() - row.until.getTime() > LATE_MAX_MS) return this.end(row, "missed");
      // A chat that cannot be read throws, and the next look tries again: nothing goes unasked.
      if (
        condition.after !== undefined &&
        (await this.sources.written({ botId, topic })) > condition.after &&
        // A try that broke off may be what the person answered.
        (row.attempts === 0 || !(await this.sources.told({ botId, topic }, id)))
      )
        return this.end(row, "written");
    }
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
      if (may === "gone") return await this.end(row, "gone");
      if (may === "held" || !(await this.sources.admit(row.botId, id))) {
        if (now - until.getTime() > HELD_MAX_MS) return await this.end(row, "failed");
        await this.db.update(chatWait).set({ attempts }).where(eq(chatWait.id, id));
        return;
      }
      const { condition } = row;
      const reply =
        condition.kind === "teammate" && outcome === "met"
          ? await this.sources.answered(row.userId, condition)
          : "";
      const ended = reply === null ? "gone" : outcome;
      // A try that broke off may have reached the chat, and it goes on only once.
      if (attempts === 0 || !(await this.sources.told(turn, id)))
        await this.sources.send(turn, waitNote(row, ended, reply ?? ""));
      await this.end(row, ended);
    } catch (error) {
      this.sources.log?.(`waits: a chat did not go on (${String(error)})`);
      if (attempts + 1 >= TRIES_MAX) await this.end(row, "failed");
    }
  }

  /** `until` tells whether a person moved it since `row` was read. */
  private async end(
    { id, until, condition }: WaitRow,
    end: NonNullable<WaitRow["end"]>,
  ): Promise<void> {
    await this.db
      .update(chatWait)
      .set({
        end,
        endedAt: new Date(this.now()),
        // The question's words stay in the two chats; nothing reads them here any more.
        ...(condition.kind === "teammate"
          ? { condition: { ...condition, delivery: { ...condition.delivery, message: "" } } }
          : {}),
      })
      .where(and(eq(chatWait.id, id), eq(chatWait.until, until), isNull(chatWait.endedAt)));
    this.changed();
  }

  private changed(): void {
    for (const listener of this.listeners) listener();
  }
}
