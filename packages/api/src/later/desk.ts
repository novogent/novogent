import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { laterFile, laterMessage } from "@novogent/db/schema/later-messages";
import {
  and,
  asc,
  count,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  or,
  sum,
} from "drizzle-orm";

import { requirePutOffTime } from "../company/put-off";
import { notifierFor } from "../push/notifier";
import { conversationPlace } from "../schemas/conversation";
import {
  GROUP_MAX_FILE_BYTES,
  GROUP_MAX_FILES,
  GROUP_MAX_FILES_BYTES,
} from "../schemas/group-limits";
import {
  LATER_FILES_BYTES,
  LATER_MAX,
  type LaterFile,
  type LaterMessage,
  type LaterProblem,
} from "../schemas/later";

const HOUR_MS = 3_600_000;
/** A message this much past its time is kept instead of sent. */
const TOO_LATE_MS = 24 * HOUR_MS;
/** From here on a message that went late says when it was meant for. */
const LATE_MS = 5 * 60_000;
/** How long the word that a message went late stays when nobody closes it. */
const LATE_KEPT_MS = 7 * 24 * HOUR_MS;
/** How long a message its writer took back can still return, and an unused file is kept. */
const LOOSE_KEPT_MS = HOUR_MS;
/** The longest one timer waits; a later moment is timed again from there. */
const MAX_TIMER_MS = 6 * HOUR_MS;
/** A Bot whose Hermes is away is tried again this often, this many times. */
const AGAIN_MS = 30_000;
const AGAIN_TIMES = 20;
/** How often a stopped Bot is looked at while a message waits for it; its release hurries this. */
const HELD_MS = 60_000;

type Row = typeof laterMessage.$inferSelect;

export class LaterNotFound extends Error {}
/** It is on its way, so it can no longer be changed or taken back. */
export class LaterOnItsWay extends Error {}
export class TooManyLater extends Error {}
export class NoRoomForFiles extends Error {}
/** A file it names is gone or went with another message. */
export class LaterFileGone extends Error {}
/** Neither words nor a file, or more files than a group takes. */
export class LaterRefused extends Error {}

/** A file as it goes out. */
export interface LaterBytes {
  id: string;
  name: string;
  type: string;
  bytes: Uint8Array<ArrayBuffer>;
}

/** One try. `key` stays the same while the message does, so a group never shows it twice. */
export interface LaterTry {
  userId: string;
  chat: string;
  text: string;
  audience: string | null;
  key: string;
  files(): Promise<LaterBytes[]>;
}

/** `again`: nothing was sent and the reason may pass by itself. */
export type LaterOutcome =
  | { kind: "sent" }
  | { kind: "again" }
  | { kind: "problem"; problem: LaterProblem };

export interface LaterOptions {
  db: Database;
  send(attempt: LaterTry): Promise<LaterOutcome>;
  /** Whether the chat's Bot may work now, so that what is held for it can go. */
  mayWork?(chat: string): Promise<boolean>;
  now?: () => number;
  log?: (line: string) => void;
}

const newId = () => randomBytes(12).toString("base64url");
const isGroup = (chat: string) => conversationPlace(chat)?.kind === "group";
const lineOf = ({ userId, chat }: Pick<Row, "userId" | "chat">) => `${userId} ${chat}`;

/**
 * The messages people wrote to be sent later: keeps each with its files, sends it at its time as
 * its writer would, and keeps one that could not go with the reason. Only its writer hears of it.
 */
export class LaterDesk {
  private readonly db: Database;
  private readonly now: () => number;
  private readonly listeners = new Set<(userId: string) => void>();
  /** The chats one of whose messages is on its way; the next of the same chat follows it. */
  private readonly busy = new Set<string>();
  private readonly tries = new Map<string, { times: number; next: number }>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;

  constructor(private readonly options: LaterOptions) {
    this.db = options.db;
    this.now = options.now ?? Date.now;
  }

  /** Calls `listener` with the person whose messages changed. */
  subscribe(listener: (userId: string) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Settles what the last stop broke off, then sends what came due and times the next. */
  async start(): Promise<void> {
    this.stopped = false;
    const broken = await this.db
      .select()
      .from(laterMessage)
      .where(eq(laterMessage.state, "sending"));
    for (const row of broken)
      // A group takes one key once, so it is simply sent again; a Bot's chat may hold it already.
      if (isGroup(row.chat)) await this.put(row, { state: "waiting" });
      else await this.keep(row, "unknown");
    await this.watch();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Some Bot may have been let work again. */
  hurry(): void {
    if (!this.stopped) this.wake();
  }

  /** The person's messages that wait, went late or did not go, the next first. */
  async list(userId: string): Promise<LaterMessage[]> {
    const rows = await this.db
      .select()
      .from(laterMessage)
      .where(and(eq(laterMessage.userId, userId), isNull(laterMessage.takenAt)))
      .orderBy(asc(laterMessage.sendAt));
    return this.withFiles(rows);
  }

  /** Keeps a file until the message it goes with is set. */
  async attach(userId: string, file: File): Promise<LaterFile> {
    await this.drop();
    const [held] = await this.db
      .select({ bytes: sum(laterFile.size).mapWith(Number) })
      .from(laterFile)
      .where(eq(laterFile.userId, userId));
    if ((held?.bytes ?? 0) + file.size > LATER_FILES_BYTES) throw new NoRoomForFiles();
    const kept = { id: newId(), name: file.name, type: file.type, size: file.size };
    await this.db
      .insert(laterFile)
      .values({ ...kept, userId, bytes: Buffer.from(await file.arrayBuffer()) });
    return kept;
  }

  /** Without `sendAt` it goes once the chat's stopped Bot may work, which it may do already. */
  async set(
    userId: string,
    given: { chat: string; text: string; files: string[]; audience?: string; sendAt?: number },
  ): Promise<LaterMessage> {
    const { files, sendAt, ...fields } = given;
    if (sendAt !== undefined) requirePutOffTime(sendAt, this.now());
    else if (isGroup(given.chat)) throw new LaterRefused("A group's message needs a time");
    const at = new Date(sendAt ?? this.now());
    if (!given.text && files.length === 0) throw new LaterRefused("Nothing to send");
    const row = await this.db.transaction(async (tx) => {
      const [held] = await tx
        .select({ open: count() })
        .from(laterMessage)
        .where(and(eq(laterMessage.userId, userId), isNull(laterMessage.takenAt)));
      if ((held?.open ?? 0) >= LATER_MAX) throw new TooManyLater();
      const [made] = await tx
        .insert(laterMessage)
        .values({
          ...fields,
          id: newId(),
          userId,
          sendAt: at,
          ...(sendAt === undefined ? { state: "held" as const, heldSince: at } : {}),
        })
        .returning();
      if (!made) throw new Error("The message was not kept");
      const sizes: number[] = [];
      for (const [place, id] of files.entries()) {
        const [taken] = await tx
          .update(laterFile)
          .set({ messageId: made.id, place })
          .where(
            and(eq(laterFile.id, id), eq(laterFile.userId, userId), isNull(laterFile.messageId)),
          )
          .returning({ size: laterFile.size });
        if (!taken) throw new LaterFileGone(id);
        sizes.push(taken.size);
      }
      if (
        isGroup(given.chat) &&
        (sizes.length > GROUP_MAX_FILES ||
          sizes.some((size) => size > GROUP_MAX_FILE_BYTES) ||
          sizes.reduce((all, size) => all + size, 0) > GROUP_MAX_FILES_BYTES)
      )
        throw new LaterRefused("The files are too large for a group");
      return made;
    });
    this.changed(userId);
    this.wake();
    return this.shown(row);
  }

  /** New words, another time, or both; one that did not go waits again once it has a new time. */
  async change(
    userId: string,
    id: string,
    { text, sendAt, audience }: { text?: string; sendAt?: number; audience?: string },
  ): Promise<LaterMessage> {
    if (sendAt !== undefined) requirePutOffTime(sendAt, this.now());
    const row = await this.own(userId, id);
    if (text === "" && (await this.shown(row)).files.length === 0)
      throw new LaterRefused("Nothing to send");
    this.tries.delete(id);
    // What may have arrived in a Bot's chat goes again as a message of its own.
    const another = text !== undefined || (sendAt !== undefined && !isGroup(row.chat));
    const next = await this.put(row, {
      ...(text === undefined ? {} : { text }),
      ...(another ? { version: row.version + 1 } : {}),
      ...(audience === undefined ? {} : { audience }),
      ...(sendAt === undefined
        ? {}
        : {
            sendAt: new Date(sendAt),
            state: "waiting" as const,
            problem: null,
            heldSince: null,
          }),
    });
    if (!next) throw new LaterOnItsWay(id);
    this.wake();
    return this.shown(next);
  }

  /** Sends it now and says why when it did not go; it then stays as it was. */
  async sendNow(userId: string, id: string, audience?: string): Promise<LaterProblem | null> {
    const row = await this.own(userId, id);
    const claimed = await this.put(row, {
      state: "sending",
      version: isGroup(row.chat) ? row.version : row.version + 1,
      ...(audience === undefined ? {} : { audience }),
    });
    if (!claimed) throw new LaterOnItsWay(id);
    const outcome = await this.send(claimed);
    if (outcome.kind === "sent") {
      await this.gone(claimed);
      return null;
    }
    const problem = outcome.kind === "again" ? "unreachable" : outcome.problem;
    const waits = row.state !== "unsent" && problem !== "unknown";
    await this.put(claimed, waits ? { state: row.state } : { state: "unsent", problem });
    if (waits) this.wake();
    return problem;
  }

  /** Takes it back, or with `taken` false brings it back while it is still kept. */
  async take(userId: string, id: string, taken: boolean): Promise<void> {
    const [row] = await this.db
      .update(laterMessage)
      .set({ takenAt: taken ? new Date(this.now()) : null })
      .where(
        and(
          eq(laterMessage.id, id),
          eq(laterMessage.userId, userId),
          ne(laterMessage.state, "sending"),
        ),
      )
      .returning();
    if (!row) {
      await this.own(userId, id);
      throw new LaterOnItsWay(id);
    }
    this.changed(userId);
    this.wake();
  }

  private async own(userId: string, id: string): Promise<Row> {
    const [row] = await this.db
      .select()
      .from(laterMessage)
      .where(
        and(
          eq(laterMessage.id, id),
          eq(laterMessage.userId, userId),
          isNull(laterMessage.takenAt),
          ne(laterMessage.state, "late"),
        ),
      );
    if (!row) throw new LaterNotFound(id);
    if (row.state === "sending") throw new LaterOnItsWay(id);
    return row;
  }

  /** Writes only over the message as it was read, so a change and its sending never cross. */
  private async put(
    row: Row,
    values: Partial<typeof laterMessage.$inferInsert>,
  ): Promise<Row | null> {
    const [next] = await this.db
      .update(laterMessage)
      .set(values)
      .where(
        and(
          eq(laterMessage.id, row.id),
          eq(laterMessage.state, row.state),
          eq(laterMessage.version, row.version),
          isNull(laterMessage.takenAt),
        ),
      )
      .returning();
    if (next) this.changed(row.userId);
    return next ?? null;
  }

  private wake(): void {
    void this.watch();
  }

  /** Looks once; a look that broke off is made again, or what waits would stay until a restart. */
  private async watch(): Promise<void> {
    try {
      await this.look();
    } catch (error) {
      this.options.log?.(`later: messages were not looked at (${String(error)})`);
      if (this.stopped) return;
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => this.wake(), AGAIN_MS);
      this.timer.unref?.();
    }
  }

  /** Sends what is due, each chat's in their order, and times the next. */
  private async look(): Promise<void> {
    if (this.stopped) return;
    await this.drop();
    await this.release();
    const now = this.now();
    const due = await this.db
      .select()
      .from(laterMessage)
      .where(
        and(
          eq(laterMessage.state, "waiting"),
          isNull(laterMessage.takenAt),
          lte(laterMessage.sendAt, new Date(now)),
        ),
      )
      .orderBy(asc(laterMessage.sendAt));
    const chats = new Map<string, Row[]>();
    for (const row of due) {
      if ((this.tries.get(row.id)?.next ?? 0) > now) continue;
      const line = lineOf(row);
      if (!this.busy.has(line)) chats.set(line, [...(chats.get(line) ?? []), row]);
    }
    for (const line of chats.keys()) this.busy.add(line);
    const going = Array.from(chats, async ([line, rows]) => {
      try {
        for (const [at, row] of rows.entries()) {
          await this.go(row);
          if (row.heldSince && (await this.stays(row, rows.slice(at + 1)))) break;
        }
      } finally {
        this.busy.delete(line);
      }
    });
    // Timed before the sending, which may take minutes, and once more with what it changed.
    await Promise.all([this.schedule(), ...going]);
    if (going.length > 0) await this.schedule();
  }

  /**
   * Lets the messages of a Bot that may work again go, in their order. One older than a day asks
   * its writer first, since what it says may no longer hold.
   */
  private async release(): Promise<void> {
    const held = await this.db
      .select()
      .from(laterMessage)
      .where(and(eq(laterMessage.state, "held"), isNull(laterMessage.takenAt)));
    const free = new Map<string, boolean>();
    for (const row of held) {
      const { chat, sendAt } = row;
      if (!free.has(chat)) free.set(chat, (await this.options.mayWork?.(chat)) ?? true);
      if (!free.get(chat)) continue;
      if (this.now() - sendAt.getTime() >= TOO_LATE_MS) await this.keep(row, "old");
      else await this.put(row, { state: "waiting" });
    }
  }

  private async schedule(): Promise<void> {
    if (this.stopped) return;
    const rows = await this.db
      .select({
        id: laterMessage.id,
        userId: laterMessage.userId,
        chat: laterMessage.chat,
        at: laterMessage.sendAt,
        state: laterMessage.state,
      })
      .from(laterMessage)
      .where(and(inArray(laterMessage.state, ["waiting", "held"]), isNull(laterMessage.takenAt)));
    if (this.stopped) return;
    const waiting = rows.filter((row) => !this.busy.has(lineOf(row)));
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (waiting.length === 0) return;
    const next = Math.min(
      ...waiting.map(({ id, at, state }) =>
        state === "held"
          ? this.now() + HELD_MS
          : Math.max(at.getTime(), this.tries.get(id)?.next ?? 0),
      ),
    );
    this.timer = setTimeout(
      () => this.wake(),
      Math.min(Math.max(0, next - this.now()), MAX_TIMER_MS),
    );
    this.timer.unref?.();
  }

  private async go(row: Row): Promise<void> {
    if (this.now() - row.sendAt.getTime() >= TOO_LATE_MS)
      return this.keep(row, row.heldSince ? "old" : "missed");
    const claimed = await this.put(row, { state: "sending" });
    if (!claimed) return;
    const outcome = await this.send(claimed);
    if (outcome.kind === "sent") {
      this.tries.delete(row.id);
      // One held for a stopped Bot was never meant for a moment, so it is not late.
      if (row.heldSince || this.now() - row.sendAt.getTime() < LATE_MS) return this.gone(claimed);
      await this.put(claimed, { state: "late" });
      await this.db.delete(laterFile).where(eq(laterFile.messageId, row.id));
      return;
    }
    if (outcome.kind === "problem") {
      const { problem } = outcome;
      // Stopped again before it went: it goes back to waiting for the Bot.
      if (row.heldSince && (problem === "paused" || problem === "budget"))
        await this.put(claimed, { state: "held" });
      else await this.keep(claimed, problem);
      return;
    }
    const times = (this.tries.get(row.id)?.times ?? 0) + 1;
    if (times >= AGAIN_TIMES) return this.keep(claimed, "unreachable");
    this.tries.set(row.id, { times, next: this.now() + AGAIN_MS });
    await this.put(claimed, { state: "waiting" });
  }

  /**
   * Whether a held message still waits after its try. What was written after it then waits as long,
   * so a Bot never reads them out of order.
   */
  private async stays(row: Row, after: Row[]): Promise<boolean> {
    const [now] = await this.db
      .select({ state: laterMessage.state })
      .from(laterMessage)
      .where(and(eq(laterMessage.id, row.id), isNull(laterMessage.takenAt)));
    if (now?.state !== "waiting" && now?.state !== "held") return false;
    const next = this.tries.get(row.id)?.next ?? 0;
    for (const each of after)
      if (now.state === "held" && each.heldSince) await this.put(each, { state: "held" });
      else this.tries.set(each.id, { times: this.tries.get(each.id)?.times ?? 0, next });
    return true;
  }

  private async send(row: Row): Promise<LaterOutcome> {
    const { id, userId, chat, text, audience, version } = row;
    try {
      return await this.options.send({
        userId,
        chat,
        text,
        audience,
        key: `later-${id}-${version}`,
        files: () => this.bytesOf(id),
      });
    } catch (error) {
      // Left as it is, the message would show as on its way until the server starts again.
      this.options.log?.(`later: a message broke off on its way (${String(error)})`);
      return { kind: "problem", problem: "unknown" };
    }
  }

  private async bytesOf(messageId: string): Promise<LaterBytes[]> {
    const rows = await this.db
      .select()
      .from(laterFile)
      .where(eq(laterFile.messageId, messageId))
      .orderBy(asc(laterFile.place));
    return rows.map(({ id, name, type, bytes }) => ({
      id,
      name,
      type,
      bytes: new Uint8Array(bytes),
    }));
  }

  private async gone({ id, userId }: Row): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(laterFile).where(eq(laterFile.messageId, id));
      await tx.delete(laterMessage).where(eq(laterMessage.id, id));
    });
    this.changed(userId);
  }

  /** It did not go: it stays, and its writer is told on every device. */
  private async keep(row: Row, problem: LaterProblem): Promise<void> {
    this.tries.delete(row.id);
    if (!(await this.put(row, { state: "unsent", problem }))) return;
    let notifier;
    try {
      notifier = notifierFor(this.db);
    } catch {
      return;
    }
    const { id, userId, version, text, sendAt } = row;
    await notifier.hear({
      kind: "note",
      eventId: `later:${id}:${version}:${sendAt.getTime()}`,
      fact: { kind: "unsent", botId: "", botName: "", forUser: userId, id, problem, text },
    });
  }

  /** Lets go of what was taken back, of files no message took and of old words on a late one. */
  private async drop(): Promise<void> {
    const before = (ms: number) => new Date(this.now() - ms);
    await this.db
      .delete(laterFile)
      .where(and(isNull(laterFile.messageId), lt(laterFile.at, before(LOOSE_KEPT_MS))));
    const old = await this.db
      .select({ id: laterMessage.id })
      .from(laterMessage)
      .where(
        or(
          and(isNotNull(laterMessage.takenAt), lt(laterMessage.takenAt, before(LOOSE_KEPT_MS))),
          and(eq(laterMessage.state, "late"), lt(laterMessage.sendAt, before(LATE_KEPT_MS))),
        ),
      );
    if (old.length === 0) return;
    const ids = old.map(({ id }) => id);
    await this.db.transaction(async (tx) => {
      await tx.delete(laterFile).where(inArray(laterFile.messageId, ids));
      await tx.delete(laterMessage).where(inArray(laterMessage.id, ids));
    });
  }

  private async shown(row: Row): Promise<LaterMessage> {
    const [message] = await this.withFiles([row]);
    if (!message) throw new LaterNotFound(row.id);
    return message;
  }

  private async withFiles(rows: Row[]): Promise<LaterMessage[]> {
    if (rows.length === 0) return [];
    const { bytes: _, ...columns } = getTableColumns(laterFile);
    const files = await this.db
      .select(columns)
      .from(laterFile)
      .where(
        inArray(
          laterFile.messageId,
          rows.map(({ id }) => id),
        ),
      )
      .orderBy(asc(laterFile.place));
    return rows.map(({ id, chat, text, sendAt, state, problem }) => ({
      id,
      chat,
      text,
      sendAt: sendAt.getTime(),
      state,
      problem,
      files: files
        .filter(({ messageId }) => messageId === id)
        .map(({ id: file, name, type, size }) => ({ id: file, name, type, size })),
    }));
  }

  private changed(userId: string): void {
    for (const listener of this.listeners) listener(userId);
  }
}
