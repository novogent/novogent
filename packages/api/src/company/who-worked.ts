import { workUsage as record } from "@novogent/db/schema/work-usage";
import { workUsage } from "@novogent/hermes";
import { gt } from "drizzle-orm";

import type { Access } from "../access/access";
import type { WhoWorked, Worked, WorkedDays } from "../schemas/worked";
import { runTeammateAction } from "./ability-dispatch";
import type { CompanySource } from "./installations";
import { namesOfWork, type WorkNamer } from "./work-cost";
import { refreshWorkUsage, unreadWork } from "./work-usage";

// Who worked when, from the record of each Bot's sessions (ADR-024). A run of a card or a routine is
// a session of its own; a conversation lies open for weeks, so its replies are timed in Hermes.

type Reader = CompanySource & { access: Access };
type Row = Pick<
  typeof record.$inferSelect,
  "botId" | "sessionId" | "kind" | "workId" | "helper" | "startedAt" | "activeAt"
>;
type Span = readonly [from: number, to: number];

const DAY_MS = 86_400_000;
/** Two stretches of the same work closer than this part of the period show as one. */
const GAP_SHARE = 1 / 96;

const isRun = ({ kind, helper }: Row) => helper || kind === "card" || kind === "routine";

/** When each of a Bot's conversations was answered; null when its Hermes does not say. */
async function repliesOf(
  source: Reader,
  botId: string,
  talks: readonly Row[],
  since: number,
): Promise<ReadonlyMap<string, readonly Span[]> | null> {
  if (talks.length === 0) return new Map();
  const sessions = [...talks]
    .sort((a, b) => b.activeAt.getTime() - a.activeAt.getTime())
    .slice(0, workUsage.TIMED_SESSIONS)
    .map(({ sessionId }) => sessionId);
  const reply = await runTeammateAction(source, botId, { op: "times", sessions, since }).catch(
    () => null,
  );
  if (reply?.op !== "times") return null;
  return new Map(reply.times.map(({ session, spans }) => [session, spans]));
}

type Stretch = Omit<Worked, "key">;

/** The spans of one piece of work as stretches: those that overlap or nearly touch are one. */
function stretches(name: Omit<Stretch, "from" | "to" | "runs">, spans: Span[], gap: number) {
  const found: Stretch[] = [];
  for (const [from, to] of spans.sort((a, b) => a[0] - b[0])) {
    const last = found.at(-1);
    if (last && from - last.to < gap) {
      last.runs += 1;
      last.to = Math.max(last.to, to);
    } else found.push({ ...name, from, to, runs: 1 });
  }
  return found;
}

async function workOf(
  rows: readonly Row[],
  replies: ReadonlyMap<string, readonly Span[]> | null,
  nameOf: WorkNamer,
  { since, until }: { since: number; until: number },
): Promise<Worked[]> {
  const works = new Map<string, { row: Row; spans: Span[] }>();
  for (const row of rows) {
    const key = `${row.kind}:${row.workId}`;
    const work = works.get(key) ?? { row, spans: [] };
    works.set(key, work);
    const spans: readonly Span[] = isRun(row)
      ? [[row.startedAt.getTime(), row.activeAt.getTime()]]
      : (replies?.get(row.sessionId) ?? []);
    for (const [from, to] of spans)
      if (to > since) work.spans.push([Math.max(from, since), Math.min(Math.max(from, to), until)]);
  }
  const gap = (until - since) * GAP_SHARE;
  const busy: Span[] = [];
  const named = await Promise.all(
    [...works.values()].map(async ({ row, spans }) => {
      if (spans.length === 0) return [];
      const { kind } = row;
      const name = kind === "other" ? null : await nameOf(row);
      // All that is not the caller's is one kind of busy, so not even how many it was shows.
      if (kind === "other" || !name || name.state === "private") {
        busy.push(...spans);
        return [];
      }
      return stretches({ ...name, kind, state: name.state }, spans, gap);
    }),
  );
  const hidden = { kind: "busy", state: "open", id: null, name: null, review: null } as const;
  const others = stretches(hidden, busy, gap).map((each) => ({ ...each, runs: 1 }));
  return [...named.flat(), ...others]
    .sort((a, b) => a.from - b.from)
    .map((each) => ({ ...each, key: `${each.kind}:${each.id ?? ""}:${each.from}` }));
}

/**
 * What each Bot the caller sees worked on in the last `days`, and when. Work they may not open is
 * "busy" without a name: the roster shows as much of a Bot at work.
 */
export async function whoWorked(
  source: Reader,
  days: WorkedDays,
  now = Date.now(),
): Promise<WhoWorked> {
  const { access, db } = source;
  await refreshWorkUsage(source);
  const since = now - days * DAY_MS;
  const rows = (
    await db
      .select({
        botId: record.botId,
        sessionId: record.sessionId,
        kind: record.kind,
        workId: record.workId,
        helper: record.helper,
        startedAt: record.startedAt,
        activeAt: record.activeAt,
      })
      .from(record)
      .where(gt(record.activeAt, new Date(since)))
  ).filter(({ botId }) => access.sees(botId));
  const byBot = new Map<string, Row[]>();
  for (const row of rows) byBot.set(row.botId, [...(byBot.get(row.botId) ?? []), row]);

  const nameOf = await namesOfWork(source);
  const missing = new Set(unreadWork(db).filter((botId) => access.sees(botId)));
  const bots = await Promise.all(
    [...byBot].map(async ([botId, of]) => {
      const talks = of.filter((row) => !isRun(row));
      const replies = await repliesOf(source, botId, talks, since);
      if (!replies) missing.add(botId);
      return { botId, work: await workOf(of, replies, nameOf, { since, until: now }) };
    }),
  );
  return {
    since,
    until: now,
    bots: bots.filter(({ work }) => work.length > 0),
    missing: [...missing],
  };
}
