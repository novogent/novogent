import { BOT_CHAT, readConversationsWith, solePerson } from "@novogent/auth/conversations";
import type { Database } from "@novogent/db";
import { boardRoute, workLink, type CardLocation } from "@novogent/db/schema/goals";
import { botBinding, hermesInstallation } from "@novogent/db/schema/installations";
import { workUsage as record } from "@novogent/db/schema/work-usage";
import { routines } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { and, eq, gt, inArray, type SQL } from "drizzle-orm";
import type { z } from "zod";

import type { Access } from "../access/access";
import { seesCard } from "../access/filters";
import type { UsageHistory } from "../schemas/budget";
import type { Topic } from "../schemas/topics";
import {
  COST_RUNS,
  ROUTINE_COST_DAYS,
  WORK_GROUPS,
  type CostlyWork,
  type workCostInputSchema,
  type WorkCost,
  type WorkGroup,
  type WorkLine,
  type WorkUsage,
} from "../schemas/work-cost";
import { runRoutineAction } from "./ability-dispatch";
import { activeBinding } from "./bindings";
import { CardGone } from "./board";
import {
  cardFor,
  cardPlaces,
  cardsByPlace,
  cardTime,
  companyCard,
  registerCard,
} from "./company-board";
import { conversationFor, listTopicRows, stands, topicsFor } from "./conversations";
import { companyHomes, type CompanySource } from "./installations";
import { namedReview } from "./reports";
import { requireRoom, roomFor } from "./rooms";
import { sharedTopic } from "./shared";
import { withToolCharges } from "./tool-charges";
import { localDay } from "./usage";
import { refreshWorkUsage } from "./work-usage";

// What one routine, card or conversation cost, and the work a period's usage went to (ADR-024).
// Sums come from the record; names and the right to open come from where each piece of work lies.

type Reader = CompanySource & { access: Access };
type Row = typeof record.$inferSelect;

const DAY_MS = 86_400_000;
const TOP = 10;
/** A day's peak has a cause when one piece of work made at least this much of it. */
const CAUSE_SHARE = 1 / 3;
/** SQLite takes a limited number of values in one statement. */
const IDS_AT_ONCE = 400;

const empty = (): WorkLine => ({
  cost: 0,
  tokens: { input: 0, output: 0, cacheRead: 0, reasoning: 0 },
  calls: 0,
  included: false,
  unpriced: false,
});

function addRow(into: WorkLine, row: Row): void {
  into.cost += row.cost;
  into.calls += row.calls;
  into.tokens.input += row.inputTokens;
  into.tokens.output += row.outputTokens;
  into.tokens.cacheRead += row.cacheReadTokens;
  into.tokens.reasoning += row.reasoningTokens;
  into.included ||= row.included;
  into.unpriced ||= row.unpriced;
}

export function sumOf(rows: readonly Row[]): WorkLine {
  const line = empty();
  for (const row of rows) addRow(line, row);
  return line;
}

const tokensOf = ({ tokens }: Pick<WorkLine, "tokens">) => tokens.input + tokens.output;
const costliest = (a: WorkLine, b: WorkLine) => b.cost - a.cost || tokensOf(b) - tokensOf(a);

function grouped<Key extends string>(
  rows: readonly Row[],
  of: (row: Row) => Key,
): Map<Key, [Row, ...Row[]]> {
  const parts = new Map<Key, [Row, ...Row[]]>();
  for (const row of rows) {
    const part = parts.get(of(row));
    if (part) part.push(row);
    else parts.set(of(row), [row]);
  }
  return parts;
}

// ── The usage of a period by its work ─────────────────────────────────────────

const GROUP_OF: Readonly<Record<Row["kind"], WorkGroup>> = {
  chat: "chats",
  topic: "chats",
  routine: "routines",
  card: "cards",
  group: "groups",
  other: "other",
};

/** The installations each Bot is and was bound to. */
async function homesOfBots(db: Database): Promise<Map<string, string[]>> {
  const homes = new Map<string, string[]>();
  for (const { botId, installationId } of await db
    .select({ botId: botBinding.botId, installationId: botBinding.installationId })
    .from(botBinding))
    homes.set(botId, [...(homes.get(botId) ?? []), installationId]);
  return homes;
}

/** The Bot, the kind and the id that say which piece of work a row is of. */
type WorkRef = Pick<Row, "botId" | "kind" | "workId">;
type CardIdOf = (row: WorkRef) => string | null;

/** The company's id of a row's card, wherever it lay then; null for one no board has listed yet. */
async function cardIds(db: Database): Promise<CardIdOf> {
  const [homes, cards] = await Promise.all([homesOfBots(db), cardsByPlace({ db })]);
  return ({ botId, workId }) => {
    for (const home of homes.get(botId) ?? []) {
      const id = cards.get(`${home}/${workId}`);
      if (id) return id;
    }
    return null;
  };
}

/** A group or a card is one piece of work whichever Bots did it; all other work is one Bot's. */
function keyOf(row: Row, cardId: CardIdOf): string {
  if (row.kind === "group") return JSON.stringify([row.kind, row.workId]);
  const card = row.kind === "card" ? cardId(row) : null;
  return JSON.stringify(card ? [row.kind, card] : [row.kind, row.botId, row.workId]);
}

type Named = Pick<CostlyWork, "id" | "name" | "review" | "state">;
const closed = (state: "private" | "gone"): Named => ({
  id: null,
  name: null,
  review: null,
  state,
});
const open = (id: string | null, name: string | null): Named => ({
  id,
  name: name?.trim() || null,
  review: null,
  state: "open",
});

/** Names pieces of work for one caller, reading a Bot's topics once however many of them count. */
class Names {
  private readonly topics = new Map<string, Promise<ReadonlyMap<string, Topic>>>();
  private sole: Promise<boolean> | undefined;

  constructor(
    private readonly source: Reader,
    private readonly cardId: CardIdOf,
  ) {}

  async of(row: WorkRef): Promise<Named> {
    // Hermes keeps nothing of a Bot that was removed, so there is nothing left to open.
    const here = await activeBinding(this.source.db, row.botId).catch(() => null);
    const lasting = row.kind === "group" || (row.kind === "card" && this.cardId(row) !== null);
    if (!here && !lasting) return closed("gone");
    if (row.kind === "routine") return this.routine(row);
    if (row.kind === "card") return this.card(row);
    if (row.kind === "group") return this.group(row.workId);
    return this.conversation(row);
  }

  /** Nobody else has an account, so no conversation here is somebody else's. */
  private alone(): Promise<boolean> {
    const { access, db } = this.source;
    return (this.sole ??= solePerson(db).then((id) => id !== null && id === access.person?.id));
  }

  private async routine({ botId, workId }: WorkRef): Promise<Named> {
    if (!this.source.access.may(botId, "assign")) return closed("private");
    const found = await runRoutineAction(this.source, botId, {
      op: "get",
      routineId: workId,
    }).catch(() => null);
    // Out of reach: its page says so and reads it again.
    if (!found) return open(workId, null);
    if (found.op !== "get") return closed("gone");
    const name = routines.routineName(found.value.job);
    return { ...open(workId, name), review: namedReview(found.value.job, name) };
  }

  /** The right follows whoever holds the card now, as on the board. */
  private async card(row: WorkRef): Promise<Named> {
    const { access } = this.source;
    const id = this.cardId(row) ?? (await this.unlisted(row));
    if (!id) return closed("gone");
    try {
      const card = await companyCard(this.source, id);
      return seesCard(access, card) ? open(id, card.title) : closed("private");
    } catch (error) {
      if (error instanceof CardGone) return closed("gone");
      // Out of reach: its page says so and reads it again.
      return access.may(row.botId, "assign") ? open(id, null) : closed("private");
    }
  }

  /** The id of a card no board has listed yet, on the computer its Bot is on. */
  private async unlisted({ botId, workId }: WorkRef): Promise<string | null> {
    const { db } = this.source;
    const { installationId } = await activeBinding(db, botId);
    const home = (await companyHomes(db)).find((each) => each.id === installationId);
    return home ? (await registerCard(this.source, home, workId)).id : null;
  }

  private async group(id: string): Promise<Named> {
    const { access } = this.source;
    if (!access.person) return closed("private");
    try {
      const { room } = await roomFor(this.source, await this.source.hermes(), id);
      return open(id, room.name);
    } catch (error) {
      if (!(await this.alone())) return closed("private");
      const gone = error instanceof ORPCError && error.code === "NOT_FOUND";
      return gone ? closed("gone") : open(id, null);
    }
  }

  private async conversation({ botId, kind, workId }: WorkRef): Promise<Named> {
    const { access, db } = this.source;
    const { person } = access;
    if (!person || !access.may(botId, "talk")) return closed("private");
    const alone = await this.alone();
    if (kind === "chat") {
      const { main } = await readConversationsWith(db, person.id, botId);
      if (main === workId || (workId === BOT_CHAT && alone)) return open(null, null);
    } else {
      const topic = (await this.topicsOf(botId)).get(workId);
      if (topic) return open(workId, topic.title);
    }
    // A conversation in a messaging app stands in Hermes and is no topic, so ask before saying it is gone.
    if (!alone) return closed("private");
    return closed(
      (await stands(this.source, botId, workId).catch(() => true)) ? "private" : "gone",
    );
  }

  /** The Bot's topics the caller reads, as their list shows them. */
  private topicsOf(botId: string): Promise<ReadonlyMap<string, Topic>> {
    const held = this.topics.get(botId);
    if (held) return held;
    const read = Promise.all([false, true].map((kept) => listTopicRows(this.source, botId, kept)))
      .then((lists) => topicsFor(this.source, botId, lists.flat()))
      .catch((): Topic[] => [])
      .then((topics) => new Map(topics.map((topic) => [topic.id, topic])));
    this.topics.set(botId, read);
    return read;
  }
}

export type WorkNamer = (work: WorkRef) => Promise<Named>;

/** Names pieces of work for one caller, and says whether they may open them. */
export async function namesOfWork(source: Reader): Promise<WorkNamer> {
  const names = new Names(source, await cardIds(source.db));
  return (work) => names.of(work);
}

/**
 * The period's usage by the work it was for. `history` is Hermes's own count of the same period,
 * read after the record: what the record names no work for stays in "other" and is never spread.
 */
export async function usageByWork(
  source: Reader,
  history: UsageHistory,
  now = Date.now(),
): Promise<WorkUsage> {
  const { access, db } = source;
  const { days, missing, total } = history;
  const rows = (await rowsOf(db, gt(record.startedAt, new Date(now - days * DAY_MS)))).filter(
    (row) => access.sees(row.botId) && !missing.includes(row.botId),
  );

  const lines = new Map<WorkGroup, WorkLine>(WORK_GROUPS.map((kind) => [kind, empty()]));
  const lineOf = (kind: WorkGroup) => lines.get(kind) ?? empty();
  for (const row of rows) addRow(lineOf(GROUP_OF[row.kind]), row);

  const rest = lineOf("other");
  const unnamed = (line: Omit<WorkLine, "included" | "unpriced">, named: WorkLine) => {
    const left = (all: number, part: number) => Math.max(0, all - part);
    const calls = left(line.calls, named.calls);
    const cost = left(line.cost, named.cost);
    rest.cost += cost;
    rest.calls += calls;
    rest.tokens.input += left(line.tokens.input, named.tokens.input);
    rest.tokens.output += left(line.tokens.output, named.tokens.output);
    rest.tokens.cacheRead += left(line.tokens.cacheRead, named.tokens.cacheRead);
    rest.tokens.reasoning += left(line.tokens.reasoning, named.tokens.reasoning);
    if (calls > 0 && cost === 0) rest.unpriced = true;
  };
  const byBot = grouped(rows, (row) => row.botId);
  const hermes = new Map(history.byBot.map((line) => [line.botId, line]));
  let deleted = 0;
  for (const botId of new Set([...byBot.keys(), ...hermes.keys()])) {
    const known = sumOf(byBot.get(botId) ?? []);
    const counted = hermes.get(botId) ?? empty();
    unnamed(counted, known);
    deleted += Math.max(0, known.cost - counted.cost);
  }
  unnamed(history.memory, empty());
  unnamed(history.apps, empty());

  const cardId = await cardIds(db);
  const works = grouped(
    rows.filter((row) => row.kind !== "other"),
    (row) => keyOf(row, cardId),
  );
  const top = [...works.entries()]
    .map(([key, parts]) => ({ key, line: sumOf(parts) }))
    .filter(({ line }) => line.calls > 0)
    .sort((a, b) => costliest(a.line, b.line))
    .slice(0, TOP);
  const causes = peakDays(history.byDay, localDay(now, 0).slice(0, 7)).flatMap(({ day, cost }) => {
    const [first] = [...works.entries()]
      .map(([key, parts]) => ({
        key,
        line: sumOf(parts.filter((row) => localDay(row.startedAt.getTime(), 0) === day)),
      }))
      .sort((a, b) => costliest(a.line, b.line));
    return first && first.line.cost >= cost * CAUSE_SHARE ? [{ day, ...first }] : [];
  });

  const names = new Names(source, cardId);
  const named = new Map<string, Promise<Omit<CostlyWork, keyof WorkLine>>>();
  const describe = (key: string) => {
    const parts = works.get(key);
    if (!parts) throw new Error("A piece of work without its rows");
    const [{ kind }] = parts;
    const held =
      named.get(key) ??
      names.of(parts[0]).then((name) => ({
        ...name,
        kind: kind === "other" ? ("topic" as const) : kind,
        botIds: [...grouped(parts, (row) => row.botId)]
          .map(([botId, of]) => ({ botId, line: sumOf(of) }))
          .sort((a, b) => costliest(a.line, b.line))
          .map(({ botId }) => botId),
      }));
    named.set(key, held);
    return held;
  };
  return {
    days,
    total,
    byKind: WORK_GROUPS.map((kind) => ({ kind, ...lineOf(kind) })),
    top: await Promise.all(
      top.map(async ({ key, line }) => ({ ...line, ...(await describe(key)) })),
    ),
    causes: await Promise.all(
      causes.map(async ({ day, key, line }) => ({
        day,
        work: { ...line, ...(await describe(key)) },
      })),
    ),
    // Two readings of the same sums differ by a rounding, which is no deleted conversation.
    deleted: deleted >= 0.005 ? deleted : 0,
    missing,
  };
}

/** The costliest day of the period and the costliest of `month`, once when they are the same. */
function peakDays(days: UsageHistory["byDay"], month: string): UsageHistory["byDay"] {
  const peak = (among: UsageHistory["byDay"]) =>
    among.reduce<UsageHistory["byDay"][number] | null>(
      (best, day) => (day.cost > (best?.cost ?? 0) ? day : best),
      null,
    );
  const found = [peak(days), peak(days.filter(({ day }) => day.startsWith(`${month}-`)))];
  return [...new Set(found)].filter((day) => day !== null);
}

// ── One piece of work ─────────────────────────────────────────────────────────

function costOf(
  access: Access,
  rows: readonly Row[],
  { days = null, time = null }: Partial<Pick<WorkCost, "days" | "time">> = {},
  now = Date.now(),
): WorkCost {
  const since = days === null ? 0 : now - days * DAY_MS;
  const runs = [...grouped(rows, (row) => `${row.botId}/${row.root}`).values()].map((parts) => {
    const own = parts.find((row) => row.sessionId === row.root) ?? parts[0];
    const ended = parts.map((row) => row.endedAt?.getTime() ?? null);
    return {
      parts,
      startedAt: Math.min(...parts.map((row) => row.startedAt.getTime())),
      endedAt: ended.includes(null) ? null : Math.max(...ended.map((at) => at ?? 0)),
      model: own.model,
      id: own.root,
      botId: own.botId,
    };
  });
  // A run counts with all its helpers or not at all, so the sum is that of the runs it names.
  const counted = runs.filter((run) => run.startedAt > since);
  const within = counted.flatMap((run) => run.parts);
  const seen = (botId: string) => (access.sees(botId) ? botId : "");
  return {
    days,
    total: sumOf(within),
    helpers: sumOf(within.filter((row) => row.helper)),
    runs: counted.length,
    latest: runs
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, COST_RUNS)
      .map(({ parts, botId, ...run }) => ({
        ...sumOf(parts),
        ...run,
        botId: seen(botId) || null,
      })),
    byBot: [...grouped(within, (row) => seen(row.botId))]
      .map(([botId, parts]) => ({ ...sumOf(parts), botId: botId || null }))
      .sort(costliest),
    byModel: [...grouped(within, (row) => `${row.service}\u0000${row.model}`).values()]
      .map((parts) => ({ ...sumOf(parts), model: parts[0].model, service: parts[0].service }))
      .sort(costliest),
    time,
  };
}

/** Sessions of the record, each with what its priced tool calls cost. */
export const rowsOf = async (db: Database, where: SQL | undefined): Promise<Row[]> =>
  withToolCharges(db, await db.select().from(record).where(where));

/** The rows of the cards at `places`; a card's id is only its own on the board of its computer. */
async function cardRows(db: Database, places: readonly CardLocation[]): Promise<Row[]> {
  if (places.length === 0) return [];
  const homes = await homesOfBots(db);
  const wanted = new Set(places.map((at) => `${at.installationId}/${at.cardId}`));
  const cards = [...new Set(places.map((at) => at.cardId))];
  const rows: Row[] = [];
  for (let i = 0; i < cards.length; i += IDS_AT_ONCE)
    rows.push(
      ...(await rowsOf(
        db,
        and(eq(record.kind, "card"), inArray(record.workId, cards.slice(i, i + IDS_AT_ONCE))),
      )),
    );
  return rows.filter((row) =>
    homes.get(row.botId)?.some((installation) => wanted.has(`${installation}/${row.workId}`)),
  );
}

/** The sessions of each Bot that worked on a card, on every board it lay on, newest first. */
export async function cardSessions(
  source: CompanySource,
  id: string,
): Promise<ReadonlyMap<string, readonly string[]>> {
  const rows = await cardRows(source.db, await cardPlaces(source, id));
  const newest = rows
    .filter((row) => !row.helper)
    .sort((a, b) => b.activeAt.getTime() - a.activeAt.getTime());
  return new Map(
    [...grouped(newest, (row) => row.botId)].map(([botId, of]) => [
      botId,
      of.map(({ sessionId }) => sessionId),
    ]),
  );
}

/** The person's main chat with the Bot as the record names it; reading a cost opens none. */
async function mainChat(db: Database, botId: string, userId: string): Promise<string | null> {
  const { main } = await readConversationsWith(db, userId, botId);
  return main ?? ((await solePerson(db)) === userId ? BOT_CHAT : null);
}

/** Where the cards handed over for a project lie, those of Bots the caller may give work alone. */
async function projectPlaces({ access, db }: Reader, project: string): Promise<CardLocation[]> {
  const links = (await db.select().from(workLink).where(eq(workLink.projectId, project))).filter(
    (link) => seesCard(access, { botId: link.assignee }),
  );
  const ids = links.map((link) => link.cardId);
  const places: CardLocation[] = [];
  for (let i = 0; i < ids.length; i += IDS_AT_ONCE) {
    const routes = await db
      .select()
      .from(boardRoute)
      .where(inArray(boardRoute.id, ids.slice(i, i + IDS_AT_ONCE)));
    for (const { installationId, cardId, previous } of routes)
      places.push({ installationId, cardId }, ...previous);
  }
  const routed = new Set(places.map((at) => at.cardId));
  const [primary] = await db
    .select({ id: hermesInstallation.id })
    .from(hermesInstallation)
    .where(eq(hermesInstallation.primary, true));
  // A card of the company's own board has no route until somebody opens it, and keeps its own id.
  if (primary)
    for (const cardId of ids)
      if (!routed.has(cardId) && !cardId.startsWith("c~"))
        places.push({ installationId: primary.id, cardId });
  return places;
}

/**
 * What one piece of work cost, for whoever may read it: a routine's and a card's follow the right to
 * give the Bot work, a conversation's belong to whoever is in it. Anything else does not exist.
 */
export async function workCost(
  source: Reader,
  input: z.output<typeof workCostInputSchema>,
): Promise<WorkCost> {
  const { access, db } = source;
  switch (input.kind) {
    case "routine": {
      access.require(input.botId, "assign");
      await refreshWorkUsage(source, input.botId);
      const rows = await rowsOf(
        db,
        and(eq(record.botId, input.botId), eq(record.kind, "routine"), eq(record.workId, input.id)),
      );
      return costOf(access, rows, { days: ROUTINE_COST_DAYS });
    }
    case "card": {
      const card = await cardFor(source, input.id).catch((error: unknown) => {
        throw error instanceof CardGone ? new ORPCError("NOT_FOUND") : error;
      });
      await refreshWorkUsage(source, card.botId ?? undefined);
      const places = await cardPlaces(source, input.id);
      const [rows, time] = await Promise.all([
        cardRows(db, places),
        cardTime(source, places).catch(() => null),
      ]);
      return costOf(access, rows, { time });
    }
    case "project": {
      await refreshWorkUsage(source);
      return costOf(access, await cardRows(db, await projectPlaces(source, input.id)));
    }
    case "group": {
      await requireRoom(source, input.id);
      await refreshWorkUsage(source);
      const rows = await rowsOf(db, and(eq(record.kind, "group"), eq(record.workId, input.id)));
      return costOf(access, rows);
    }
    case "chat": {
      const { id } = access.requirePerson();
      const shared =
        input.topic !== null && (await sharedTopic(db, access, input.botId, input.topic));
      if (!shared) access.require(input.botId, "message");
      const session = shared
        ? input.topic
        : input.topic === null
          ? await mainChat(db, input.botId, id)
          : await conversationFor(source, input.botId, id, input.topic);
      if (session === null) return costOf(access, []);
      await refreshWorkUsage(source, input.botId);
      const rows = await rowsOf(
        db,
        and(
          eq(record.botId, input.botId),
          inArray(record.kind, ["chat", "topic"]),
          eq(record.workId, session),
        ),
      );
      return costOf(access, rows);
    }
  }
}
