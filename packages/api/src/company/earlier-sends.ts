import type { Database } from "@novogent/db";
import { botAction } from "@novogent/db/schema/actions";
import { decision } from "@novogent/db/schema/company";
import { kanban } from "@novogent/hermes";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import { BOT_ACTION_DAYS } from "../schemas/actions";

// What a card's or a routine's earlier attempts already sent (ADR-024). The plugin asks the server
// before every send it knows, which keeps it with the work it was made for; the log of the Bot's
// calls says how it ended. What a script or the browser sent is seen by neither.

/** The card or the routine a send belongs to: a card by its company id, a routine by Hermes's. */
const sendWorkSchema = z.object({ kind: z.enum(["card", "routine"]), id: z.string() });
export type SendWork = z.infer<typeof sendWorkSchema>;

/** The work a send's record names, for a draft held in a run and sent on from somewhere else. */
export const workOf = (data: Record<string, unknown> | null): SendWork | null =>
  sendWorkSchema.safeParse(data?.sentIn).data ?? null;

/** Where a send went out, kept in its record. */
export interface SentIn extends SendWork {
  session: string | null;
  call: string | null;
  at: number;
}

export interface EarlierSend {
  to: string;
  words: string;
  at: number;
  /** `open`: it started and nothing says how it ended, or it ended with an error. */
  ended: "sent" | "open";
}

const DAY_MS = 24 * 60 * 60 * 1000;
const field = (name: string) => sql`json_extract(${decision.data}, ${"$.sentIn." + name})`;

/** What went out for a card or a routine, oldest first; never the sends of `session` itself. */
export async function earlierSends(
  db: Database,
  work: SendWork,
  { session = null, since = 0 }: { session?: string | null; since?: number } = {},
): Promise<EarlierSend[]> {
  const rows = await db
    .select({
      botId: decision.botId,
      to: decision.title,
      words: decision.detail,
      at: sql<number>`${field("at")}`,
      session: sql<string | null>`${field("session")}`,
      call: sql<string | null>`${field("call")}`,
    })
    .from(decision)
    .where(
      and(
        eq(decision.kind, "draft"),
        sql`${field("kind")} = ${work.kind}`,
        sql`${field("id")} = ${work.id}`,
        sql`${field("at")} >= ${since}`,
        sql`json_extract(${decision.data}, '$.released') = 1`,
      ),
    )
    .orderBy(asc(field("at")));
  const earlier = rows.filter((row) => row.session === null || row.session !== session);
  const calls = earlier.flatMap(({ call }) => (call ? [call] : []));
  const ends = calls.length
    ? await db
        .select({ botId: botAction.botId, call: botAction.call, outcome: botAction.outcome })
        .from(botAction)
        .where(inArray(botAction.call, calls))
    : [];
  return earlier.flatMap(({ botId, to, words, at, call }) => {
    const outcome = ends.find((end) => end.call === call && end.botId === botId)?.outcome;
    // Something else refused the call after it was let through, so nothing went out.
    if (outcome === "blocked") return [];
    return [{ to: to ?? "", words: words ?? "", at, ended: outcome === "ok" ? "sent" : "open" }];
  });
}

/** How many messages went out for a card or a routine, or may have. */
export const countSends = async (db: Database, work: SendWork, since?: number): Promise<number> =>
  (await earlierSends(db, work, since === undefined ? {} : { since })).length;

const SHOWN = 20;
const WORDS = 120;

const inShort = (text: string) => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > WORDS ? `${line.slice(0, WORDS - 1)}…` : line;
};

const listed = (sends: readonly EarlierSend[]) =>
  sends
    .map(({ to, words, at }) =>
      [
        `- ${inShort(to)}`,
        words ? `: ${inShort(words)}` : "",
        ` (${new Date(at).toISOString()})`,
      ].join(""),
    )
    .join("\n");

/** What a new attempt is told of the ones before it; empty when there is nothing to say. */
export function sendsNote(sends: readonly EarlierSend[], logGone: boolean): string {
  const shown = sends.slice(-SHOWN);
  const sent = shown.filter(({ ended }) => ended === "sent");
  const open = shown.filter(({ ended }) => ended === "open");
  const parts = [
    sent.length > 0
      ? `Earlier attempts at this work already sent these messages. Do not send them again:\n${listed(sent)}`
      : "",
    open.length > 0
      ? `Earlier attempts started these sends, and nothing says that they went out. Look first where each one would show, and send it only if it is not there:\n${listed(open)}`
      : "",
    sends.length > SHOWN
      ? `${sends.length - SHOWN} older ones are not listed. Look for them before you send anything.`
      : "",
    logGone
      ? "The last attempt at this work did not finish, and the record of what it did is gone. Its effects are unknown. Before you send, book, pay or change anything outside the company, look whether it is done already."
      : "",
  ].filter(Boolean);
  if (parts.length === 0) return "";
  return [
    ...parts,
    ...(sends.length > 0 ? ["What a script or the browser sent is not in this list."] : []),
  ].join("\n\n");
}

/** How an attempt ends when its Bot brought it to an end itself, in Hermes's words. */
const ENDED_ITSELF: ReadonlySet<string> = new Set([
  "completed",
  "review_requested",
  "changes_requested",
  "blocked",
]);

/** What the Bot that works on a card is told of the attempts before; nothing during a check. */
export async function cardSendsNote(
  db: Database,
  { id, detail }: { id: string; detail: kanban.CardDetail },
  session: string | null,
  now = Date.now(),
): Promise<string> {
  if (kanban.reviewSince(detail) !== null) return "";
  const last = detail.runs?.findLast(({ ended_at }) => ended_at);
  const logGone =
    !!last?.ended_at &&
    !ENDED_ITSELF.has(last.outcome ?? "") &&
    last.ended_at * 1000 < now - BOT_ACTION_DAYS * DAY_MS;
  return sendsNote(await earlierSends(db, { kind: "card", id }, { session }), logGone);
}

/** What a routine's run is told when the one before it failed, which began at `failedAt` (ms). */
export async function routineSendsNote(
  db: Database,
  routineId: string,
  { failedAt, session }: { failedAt: number; session: string | null },
  now = Date.now(),
): Promise<string> {
  const sends = await earlierSends(
    db,
    { kind: "routine", id: routineId },
    { session, since: failedAt },
  );
  return sendsNote(sends, failedAt < now - BOT_ACTION_DAYS * DAY_MS);
}
