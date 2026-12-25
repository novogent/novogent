import { randomBytes } from "node:crypto";

import { openAccount } from "@novogent/auth/people";
import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { colleagueAnswer, colleagueRequest } from "@novogent/db/schema/colleague-requests";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
} from "drizzle-orm";
import type { z } from "zod";

import { notifierFor } from "../push/notifier";
import {
  DUE_MAX_MS,
  DUE_MIN_MS,
  REMIND_AFTER_MS,
  REMIND_BEFORE_MS,
  REQUESTS_MAX,
  type askColleaguesSchema,
  type ReceivedRequest,
  type SentRequest,
} from "../schemas/colleagues";
import type { NoteFact } from "../schemas/notifications";
import type { Participant } from "../schemas/participant";

/** How long a request is kept after its time. */
const KEPT_MS = 90 * 86_400_000;
/** The longest one timer waits; a later moment is timed again from there. */
const MAX_TIMER_MS = 6 * 3_600_000;

type Request = typeof colleagueRequest.$inferSelect;
type Answer = typeof colleagueAnswer.$inferSelect;
type Told = Extract<NoteFact, { kind: "colleagues" }>;

export class RequestNotFound extends Error {}
export class TooManyRequests extends Error {}
export class DueRefused extends Error {}
/** Somebody named is not a colleague with an open account. */
export class NoSuchColleague extends Error {}

const pending = inArray(colleagueAnswer.state, ["waiting", "accepted"]);

/**
 * What people ask of several colleagues at once. The desk starts no Bot: each colleague has a Bot
 * of their own do it with their own accounts, and what they send is all the author ever reads
 * (ADR-029).
 */
export class ColleagueDesk {
  private readonly listeners = new Set<(userId: string) => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;

  constructor(
    private readonly db: Database,
    private readonly now: () => number = Date.now,
  ) {}

  /** Calls `listener` with each person whose requests or answers changed. */
  subscribe(listener: (userId: string) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Times the next reminder or end; one that passed while the server was away is told now. */
  async start(): Promise<void> {
    this.stopped = false;
    await this.schedule();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Everybody with an open account besides the person. */
  people(userId: string): Promise<Participant[]> {
    return this.db
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(and(openAccount, ne(user.id, userId)))
      .orderBy(asc(user.name));
  }

  async ask(
    author: Participant,
    given: z.infer<typeof askColleaguesSchema>,
    botId: string | null,
  ): Promise<SentRequest> {
    const now = this.now();
    const dueAt = Date.parse(given.due);
    if (dueAt < now + DUE_MIN_MS || dueAt > now + DUE_MAX_MS) throw new DueRefused();
    const known = new Set((await this.people(author.id)).map(({ id }) => id));
    const people = [...new Set(given.people)];
    if (people.some((id) => !known.has(id))) throw new NoSuchColleague();
    const id = randomBytes(12).toString("base64url");
    const remindAt = dueAt - REMIND_BEFORE_MS;
    await this.db.transaction(
      async (tx) => {
        const [held] = await tx
          .select({ open: count() })
          .from(colleagueRequest)
          .where(
            and(
              eq(colleagueRequest.authorId, author.id),
              isNull(colleagueRequest.withdrawnAt),
              gt(colleagueRequest.dueAt, new Date(now)),
            ),
          );
        if ((held?.open ?? 0) >= REQUESTS_MAX) throw new TooManyRequests();
        await tx.insert(colleagueRequest).values({
          id,
          authorId: author.id,
          botId,
          title: given.title,
          prompt: given.prompt,
          dueAt: new Date(dueAt),
          remindAt: remindAt >= now + REMIND_AFTER_MS ? new Date(remindAt) : null,
          createdAt: new Date(now),
        });
        await tx
          .insert(colleagueAnswer)
          .values(people.map((userId) => ({ requestId: id, userId })));
      },
      { behavior: "immediate" },
    );
    this.changed(author.id, ...people);
    void this.schedule();
    for (const forUser of people)
      await this.tell(`asked:${id}`, {
        ...about(id, given.title),
        forUser,
        event: "asked",
        who: author.name,
      });
    return this.sentOne(author.id, id);
  }

  /** The person's own requests, the newest first. */
  async sent(authorId: string, id?: string): Promise<SentRequest[]> {
    const rows = await this.db
      .select()
      .from(colleagueRequest)
      .where(
        and(eq(colleagueRequest.authorId, authorId), id ? eq(colleagueRequest.id, id) : undefined),
      )
      .orderBy(desc(colleagueRequest.createdAt));
    if (rows.length === 0) return [];
    const answers = await this.db
      .select({ answer: colleagueAnswer, name: user.name, closedAt: user.closedAt })
      .from(colleagueAnswer)
      .innerJoin(user, eq(user.id, colleagueAnswer.userId))
      .where(
        inArray(
          colleagueAnswer.requestId,
          rows.map((row) => row.id),
        ),
      )
      .orderBy(asc(user.name));
    return rows.map((row) => ({
      ...toRequest(row),
      withdrawn: row.withdrawnAt !== null,
      answers: answers
        .filter(({ answer }) => answer.requestId === row.id)
        .map(({ answer, name, closedAt }) => ({
          person: { id: answer.userId, name },
          state: closedAt !== null && !isSettled(answer) ? ("gone" as const) : answer.state,
          // One taken back is its writer's draft again.
          text: isSettled(answer) ? answer.text : null,
          at: answer.settledAt?.getTime() ?? null,
        })),
    }));
  }

  /** What was asked of the person, the next one due first; a withdrawn request is gone for them. */
  async received(userId: string, id?: string): Promise<ReceivedRequest[]> {
    const rows = await this.db
      .select({ request: colleagueRequest, answer: colleagueAnswer, name: user.name })
      .from(colleagueAnswer)
      .innerJoin(colleagueRequest, eq(colleagueRequest.id, colleagueAnswer.requestId))
      .innerJoin(user, eq(user.id, colleagueRequest.authorId))
      .where(
        and(
          eq(colleagueAnswer.userId, userId),
          isNull(colleagueRequest.withdrawnAt),
          openAccount,
          id ? eq(colleagueRequest.id, id) : undefined,
        ),
      )
      .orderBy(asc(colleagueRequest.dueAt));
    return rows.map(({ request, answer, name }) => ({
      ...toRequest(request),
      from: { id: request.authorId, name },
      state: answer.state,
      botId: answer.botId,
      topic: answer.topic,
      text: answer.text,
    }));
  }

  /** Takes a request back, or brings it back; its colleagues see it no longer, or again. */
  async withdraw(authorId: string, id: string, withdrawn: boolean): Promise<SentRequest> {
    const [row] = await this.db
      .update(colleagueRequest)
      .set({ withdrawnAt: withdrawn ? new Date(this.now()) : null })
      .where(and(eq(colleagueRequest.id, id), eq(colleagueRequest.authorId, authorId)))
      .returning();
    if (!row) throw new RequestNotFound(id);
    const asked = await this.db
      .select({ userId: colleagueAnswer.userId })
      .from(colleagueAnswer)
      .where(eq(colleagueAnswer.requestId, id));
    this.changed(authorId, ...asked.map(({ userId }) => userId));
    void this.schedule();
    return this.sentOne(authorId, id);
  }

  /** The person's Bot works on it in `topic`, a topic of their own. */
  accept(
    userId: string,
    id: string,
    { botId, topic }: { botId: string; topic: string },
  ): Promise<ReceivedRequest> {
    return this.answer(userId, id, { state: "accepted", botId, topic, text: null }, pending);
  }

  /** Sends the author the person's words; sending again puts the new ones in place of the old. */
  share(userId: string, id: string, text: string): Promise<ReceivedRequest> {
    return this.answer(userId, id, { state: "answered", text, settledAt: new Date(this.now()) });
  }

  decline(userId: string, id: string, text: string | undefined): Promise<ReceivedRequest> {
    return this.answer(userId, id, {
      state: "declined",
      text: text || null,
      settledAt: new Date(this.now()),
    });
  }

  /** Takes an answer or a no back. The author loses the words; those of an answer stay a draft. */
  async takeBack(userId: string, id: string): Promise<ReceivedRequest> {
    const [now] = await this.received(userId, id);
    if (!now) throw new RequestNotFound(id);
    return this.answer(userId, id, {
      state: now.topic === null ? "waiting" : "accepted",
      text: now.state === "declined" ? null : now.text,
      settledAt: null,
    });
  }

  private async answer(
    userId: string,
    id: string,
    values: Partial<Answer>,
    when?: typeof pending,
  ): Promise<ReceivedRequest> {
    const [open] = await this.received(userId, id);
    if (!open) throw new RequestNotFound(id);
    const [row] = await this.db
      .update(colleagueAnswer)
      .set(values)
      .where(and(eq(colleagueAnswer.requestId, id), eq(colleagueAnswer.userId, userId), when))
      .returning();
    if (!row) throw new RequestNotFound(id);
    this.changed(userId, open.from.id);
    if (isSettled(row)) await this.closeWhenSettled(id);
    return { ...open, state: row.state, botId: row.botId, topic: row.topic, text: row.text };
  }

  /** Tells the author once nobody is left who could still answer. */
  private async closeWhenSettled(id: string): Promise<void> {
    const [left] = await this.db
      .select({ people: count() })
      .from(colleagueAnswer)
      .innerJoin(user, eq(user.id, colleagueAnswer.userId))
      .where(and(eq(colleagueAnswer.requestId, id), pending, openAccount));
    if (left?.people) return;
    const [row] = await this.db
      .update(colleagueRequest)
      .set({ toldAt: new Date(this.now()) })
      .where(and(eq(colleagueRequest.id, id), isNull(colleagueRequest.toldAt)))
      .returning();
    if (row) await this.tellAuthor(row);
  }

  private async tellAuthor({ id, authorId, title }: Request): Promise<void> {
    const people = await this.db
      .select({ state: colleagueAnswer.state })
      .from(colleagueAnswer)
      .where(eq(colleagueAnswer.requestId, id));
    this.changed(authorId);
    await this.tell(`closed:${id}`, {
      ...about(id, title),
      forUser: authorId,
      event: "closed",
      people: people.length,
      answered: people.filter(({ state }) => state === "answered").length,
    });
  }

  /** Lets go of old requests, reminds and ends those whose moment came, and times the next. */
  private async schedule(): Promise<void> {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const now = new Date(this.now());
    const { db } = this;
    await db
      .delete(colleagueRequest)
      .where(lt(colleagueRequest.dueAt, new Date(now.getTime() - KEPT_MS)));
    // Each is marked before it is told, so two overlapping looks never tell one twice.
    const remind = await db
      .update(colleagueRequest)
      .set({ remindAt: null })
      .where(and(isNull(colleagueRequest.withdrawnAt), lte(colleagueRequest.remindAt, now)))
      .returning();
    for (const row of remind) if (row.dueAt > now) await this.remind(row);
    const over = await db
      .update(colleagueRequest)
      .set({ toldAt: now })
      .where(
        and(
          isNull(colleagueRequest.withdrawnAt),
          isNull(colleagueRequest.toldAt),
          lte(colleagueRequest.dueAt, now),
        ),
      )
      .returning();
    for (const row of over) await this.tellAuthor(row);
    const open = isNull(colleagueRequest.withdrawnAt);
    const [[reminder], [end]] = await Promise.all([
      db
        .select({ at: colleagueRequest.remindAt })
        .from(colleagueRequest)
        .where(and(open, isNotNull(colleagueRequest.remindAt)))
        .orderBy(asc(colleagueRequest.remindAt))
        .limit(1),
      db
        .select({ at: colleagueRequest.dueAt })
        .from(colleagueRequest)
        .where(and(open, isNull(colleagueRequest.toldAt)))
        .orderBy(asc(colleagueRequest.dueAt))
        .limit(1),
    ]);
    const next = [reminder?.at, end?.at].flatMap((at) => (at ? [at.getTime()] : []));
    if (next.length === 0 || this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(
      () => void this.schedule(),
      Math.min(Math.max(0, Math.min(...next) - this.now()), MAX_TIMER_MS),
    );
    this.timer.unref?.();
  }

  private async remind({ id, authorId, title }: Request): Promise<void> {
    const [author] = await this.db
      .select({ name: user.name })
      .from(user)
      .where(and(eq(user.id, authorId), openAccount));
    if (!author) return;
    const left = await this.db
      .select({ userId: colleagueAnswer.userId })
      .from(colleagueAnswer)
      .where(and(eq(colleagueAnswer.requestId, id), pending));
    // An app that writes its own notes reads the request again, and sees that a day is left.
    this.changed(...left.map(({ userId }) => userId));
    for (const { userId } of left)
      await this.tell(`remind:${id}`, {
        ...about(id, title),
        forUser: userId,
        event: "remind",
        who: author.name,
      });
  }

  private async sentOne(authorId: string, id: string): Promise<SentRequest> {
    const [request] = await this.sent(authorId, id);
    if (!request) throw new RequestNotFound(id);
    return request;
  }

  private async tell(event: string, fact: Told): Promise<void> {
    let notifier;
    try {
      notifier = notifierFor(this.db);
    } catch {
      return;
    }
    await notifier.hear({ kind: "note", eventId: `colleagues:${event}:${fact.forUser}`, fact });
  }

  private changed(...people: string[]): void {
    for (const userId of new Set(people)) for (const listener of this.listeners) listener(userId);
  }
}

const isSettled = ({ state }: Pick<Answer, "state">) =>
  state === "answered" || state === "declined";

const about = (id: string, title: string) =>
  ({ kind: "colleagues", botId: "", botName: "", id, title }) as const;

const toRequest = ({ id, title, prompt, dueAt, createdAt }: Request) => ({
  id,
  title,
  prompt,
  due: dueAt.getTime(),
  at: createdAt.getTime(),
});

const desks = new WeakMap<Database, ColleagueDesk>();

/** The one desk of the installation that owns `db`. */
export function colleagueDesk(db: Database): ColleagueDesk {
  let desk = desks.get(db);
  if (!desk) desks.set(db, (desk = new ColleagueDesk(db)));
  return desk;
}
