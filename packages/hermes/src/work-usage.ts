import { z } from "zod";

import type { HermesApi } from "./api";
import { BOT_CHAT_TITLE, isMainChatTitle, PERSON_SOURCES, titlesMatch } from "./chats";
import { roomOfMemberCopy } from "./groups";
import { costOf } from "./models";
import { assertProfileName } from "./profile-name";
import { ROOM_SOURCE } from "./session-source";

const count = z.number().nullish();
const text = z.string().nullish();

const usedSchema = z.object({
  model: text,
  provider: text,
  calls: count,
  input: count,
  output: count,
  cache_read: count,
  cache_write: count,
  reasoning: count,
  estimated: count,
  actual: count,
  /** Hermes's word for the figure: `actual`, `estimated`, `included` (a plan) or `unknown`. */
  status: text,
});
type Used = z.infer<typeof usedSchema>;

const sessionSchema = z.object({
  id: z.string(),
  root: z.string(),
  source: text,
  title: text,
  messaging: z.boolean(),
  routine: text,
  card: text,
  helper: z.boolean(),
  started: z.number(),
  ended: count,
  active: z.number(),
  used: z.array(usedSchema),
});
type Session = z.infer<typeof sessionSchema>;

const pageSchema = z.object({ sessions: z.array(sessionSchema), more: z.boolean() });

const whole = z.int().nonnegative();
const id = z.string().min(1).max(512);

/** What one session of a Bot used and the work it was for; times in milliseconds. */
export const sessionWorkSchema = z.strictObject({
  sessionId: id,
  kind: z.enum(["chat", "topic", "routine", "card", "group", "other"]),
  /** The routine's, card's or group's own id, `Bot Chat`, else the root session. */
  workId: id,
  root: id,
  helper: z.boolean(),
  startedAt: whole,
  endedAt: whole.nullable(),
  activeAt: whole,
  model: z.string(),
  service: z.string(),
  cost: z.number().nonnegative(),
  calls: whole,
  inputTokens: whole,
  outputTokens: whole,
  cacheReadTokens: whole,
  cacheWriteTokens: whole,
  reasoningTokens: whole,
  included: z.boolean(),
  unpriced: z.boolean(),
});
export type SessionWork = z.infer<typeof sessionWorkSchema>;

/** One page of a Bot's sessions, newest activity first. */
export const workPageSchema = z.strictObject({
  sessions: z.array(sessionWorkSchema).max(500),
  more: z.boolean(),
});
export type WorkPage = z.infer<typeof workPageSchema>;

/** Which sessions to read: those active since `since` (ms), after skipping `offset`. */
export interface WorkPageQuery {
  since: number;
  offset: number;
}

/** How many sessions one page covers. */
export const WORK_PAGE = 500;

/** A session belongs to the work its root was opened for; its own source says only how it ran. */
function workOf(session: Session): Pick<SessionWork, "kind" | "workId"> {
  const { root, title = null } = session;
  const source = session.source ?? "";
  if (session.routine) return { kind: "routine", workId: session.routine };
  if (session.card) return { kind: "card", workId: session.card };
  const room = source === ROOM_SOURCE ? roomOfMemberCopy(title) : null;
  if (room) return { kind: "group", workId: room };
  if (PERSON_SOURCES.has(source)) {
    if (title && titlesMatch(title, BOT_CHAT_TITLE))
      return { kind: "chat", workId: BOT_CHAT_TITLE };
    return { kind: title && isMainChatTitle(title) ? "chat" : "topic", workId: root };
  }
  return { kind: session.messaging ? "topic" : "other", workId: root };
}

const amount = (value: number | null | undefined) => Math.max(0, Math.round(value ?? 0));
const ms = (seconds: number) => Math.max(0, Math.round(seconds * 1000));

/**
 * Hermes leaves the status of its helper calls (titles, reviews) empty, so one that cost nothing
 * counts as the plan's when the session's own calls on the same service did.
 */
function isIncluded(row: Used, rows: readonly Used[]): boolean {
  if (row.status) return row.status === "included";
  return rows.some((each) => each.provider === row.provider && each.status === "included");
}

export function toSessionWork(session: Session): SessionWork {
  const rows = session.used;
  const sum = (of: (row: Used) => number | null | undefined) =>
    rows.reduce((total, row) => total + amount(of(row)), 0);
  const priced = rows.map((row) => ({
    row,
    cost: Math.max(0, costOf({ estimated_cost: row.estimated, actual_cost: row.actual })),
  }));
  const free = priced.filter(({ row, cost }) => cost === 0 && amount(row.calls) > 0);
  const main = [...priced].sort(
    (a, b) => b.cost - a.cost || amount(b.row.calls) - amount(a.row.calls),
  )[0]?.row;
  return {
    sessionId: session.id,
    ...workOf(session),
    root: session.root,
    helper: session.helper,
    startedAt: ms(session.started),
    endedAt: session.ended == null ? null : ms(session.ended),
    activeAt: ms(session.active),
    model: main?.model?.trim() ?? "",
    service: main?.provider?.trim() ?? "",
    cost: priced.reduce((total, each) => total + each.cost, 0),
    calls: sum((row) => row.calls),
    inputTokens: sum((row) => row.input),
    outputTokens: sum((row) => row.output),
    cacheReadTokens: sum((row) => row.cache_read),
    cacheWriteTokens: sum((row) => row.cache_write),
    reasoningTokens: sum((row) => row.reasoning),
    included: free.some(({ row }) => isIncluded(row, rows)),
    unpriced: free.some(({ row }) => !isIncluded(row, rows)),
  };
}

/**
 * What each session of the profile used, helpers, continuations and hidden ones included, with the
 * routine, card, group or conversation it was for. Hermes's own list leaves those sessions out and
 * its analytics name no session, so Novogent's plugin serves this.
 */
export async function readWorkPage(
  hub: { api: Pick<HermesApi, "request"> },
  profile: string,
  { since, offset }: WorkPageQuery,
): Promise<WorkPage> {
  assertProfileName(profile);
  const page = await hub.api.request("POST", "/api/plugins/novogent/usage/work", {
    body: { profile, since: since / 1000, offset, limit: WORK_PAGE },
    schema: pageSchema,
  });
  return { sessions: page.sessions.map(toSessionWork), more: page.more };
}

/** How many conversations one reading of reply times covers, the limit of the plugin's route. */
export const TIMED_SESSIONS = 100;

/** When the Bot answered in one conversation: from each message to the end of its reply. */
export const sessionTimesSchema = z.strictObject({
  session: id,
  spans: z.array(z.tuple([whole, whole])),
});
export type SessionTimes = z.infer<typeof sessionTimesSchema>;

const milliseconds = (seconds: number) => Math.max(0, Math.round(seconds * 1000));

/** The replies since `since` in these conversations, their times alone; in milliseconds. */
export async function readReplyTimes(
  hub: { api: Pick<HermesApi, "request"> },
  profile: string,
  { sessions, since }: { sessions: readonly string[]; since: number },
): Promise<SessionTimes[]> {
  assertProfileName(profile);
  const { times } = await hub.api.request("POST", "/api/plugins/novogent/usage/times", {
    body: { profile, sessions, since: since / 1000 },
    schema: z.object({
      times: z.array(z.object({ session: id, spans: z.array(z.tuple([z.number(), z.number()])) })),
    }),
  });
  return times.map(({ session, spans }) => ({
    session,
    spans: spans.map(([from, to]) => [milliseconds(from), milliseconds(to)]),
  }));
}
