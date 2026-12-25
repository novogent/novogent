import type { Database } from "@novogent/db";
import { boardRoute } from "@novogent/db/schema/goals";
import { routines as hermesRoutines } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { inArray, or } from "drizzle-orm";

import type { Access } from "../access/access";
import { boardFor } from "../access/filters";
import { listRoutines, toRun } from "../routers/routines";
import { toWait } from "../routers/waits";
import type { BoardCard } from "../schemas/board";
import {
  FOLLOWING_DAYS,
  type Following,
  type Matter,
  type MatterEntry,
  type MatterRoutine,
} from "../schemas/following";
import type { Routine, RoutineRun } from "../schemas/routines";
import type { WaitRow } from "../waits/desk";
import { waitDesk } from "../waits/start";
import { runRoutineAction } from "./ability-dispatch";
import { cardFor, companyBoard, type CardOrigin } from "./company-board";
import type { CompanySource } from "./installations";
import { othersLooks } from "./looks";
import { inChat } from "./shared";

// What a Bot follows between chats: a view over the board, Hermes's routines and the waits of the
// reader's chats (ADR-024), put together on every read. A routine and a card are one matter when the
// card was made in a run of the routine, or when the routine's instruction names the card.

type Reader = CompanySource & { access: Access };

const DAY_MS = 86_400_000;
/** The runs that woke the Bot read for the newest word of a routine, and for its history. */
const LATEST_RUNS = 3;
/** The lines a history shows. */
const HISTORY = 100;
/** The matters that ended lately a list shows. */
const OVER_SHOWN = 20;

/** Every word of an instruction that has the shape of a card's id. */
const cardWords = (instruction: string): string[] =>
  instruction.match(/(?<![\w~-])(?:c~|t[_-])\w+/g) ?? [];

const looksAt = (routine: Routine): MatterRoutine["looksAt"] => {
  if (routine.watch) return "page";
  if (routine.startsWhen) return "app";
  if (routine.onlyAfterChanges) return "changes";
  return routine.check ? "check" : null;
};

/** Whose card it is, as the board counts it. */
const holderOf = (card: BoardCard) => card.transferTo ?? card.maker ?? card.botId;

interface Runs {
  looks: MatterRoutine["looks"];
  runs: RoutineRun[];
}

/** The runs that woke the Bot, with their counts, and which routine each session was a run of. */
async function readRuns(
  source: Reader,
  botId: string,
  asked: { routines: string[]; sessions: string[]; newest: number },
  now: number,
) {
  const none = { runs: new Map<string, Runs>(), made: {} as Record<string, string> };
  if (asked.routines.length === 0) return none;
  const reply = await runRoutineAction(source, botId, {
    op: "followed",
    ...asked,
    since: (now - FOLLOWING_DAYS * DAY_MS) / 1000,
  }).catch(() => null);
  if (reply?.op !== "followed") return none;
  const hidden = await othersLooks(source.db, source.access.person?.id ?? null);
  const since = Math.round(reply.value.since * 1000);
  return {
    made: reply.value.made,
    runs: new Map(
      reply.value.routines.map(({ id, looked, woke, runs }) => {
        const read = runs.map(toRun);
        return [
          id,
          {
            looks: { looked, woke, since },
            // Another person's look says how it went, not what it read.
            runs: hidden(botId, id)
              ? read.map((run) => ({ ...run, output: null, reason: null }))
              : read,
          },
        ];
      }),
    ),
  };
}

/** The waits of the chats the reader takes part in: the open ones, and those that ended lately. */
async function readWaits(source: Reader, botId: string, now: number): Promise<WaitRow[]> {
  const userId = source.access.person?.id;
  if (!userId) return [];
  const desk = waitDesk(source);
  const [open, ended] = await Promise.all([
    desk.open(),
    desk.endedSince(botId, now - FOLLOWING_DAYS * DAY_MS),
  ]);
  const rows = [...open.filter((row) => row.botId === botId), ...ended];
  const theirs = await Promise.all(
    rows.map(({ topic }) => inChat(source.db, source.access, { botId, topic, userId })),
  );
  return rows.filter((_, index) => theirs[index]);
}

/** Which of the named cards Novogent knew once, by either of their ids. */
async function onceKnown(db: Database, words: readonly string[]): Promise<ReadonlySet<string>> {
  if (words.length === 0) return new Set();
  const asked = [...new Set(words)].slice(0, 200);
  const rows = await db
    .select({ id: boardRoute.id, cardId: boardRoute.cardId })
    .from(boardRoute)
    .where(or(inArray(boardRoute.id, asked), inArray(boardRoute.cardId, asked)));
  return new Set(rows.flatMap(({ id, cardId }) => [id, cardId]));
}

interface Group {
  cards: BoardCard[];
  routines: Routine[];
  waits: WaitRow[];
  taskGone: boolean;
}

/** Puts each routine with the cards it belongs to; two routines on one card are one matter too. */
function grouped(
  cards: readonly BoardCard[],
  routines: readonly Routine[],
  waits: readonly WaitRow[],
  linked: (routine: Routine) => ReadonlySet<string>,
): Group[] {
  const groups: Group[] = [];
  for (const card of cards)
    groups.push({ cards: [card], routines: [], waits: [], taskGone: false });
  for (const routine of routines) {
    const ids = linked(routine);
    const its = groups.filter((group) => group.cards.some(({ id }) => ids.has(id)));
    const whole: Group = {
      cards: its.flatMap((group) => group.cards),
      routines: [...its.flatMap((group) => group.routines), routine],
      waits: [],
      taskGone: false,
    };
    for (const group of its) groups.splice(groups.indexOf(group), 1);
    groups.push(whole);
  }
  for (const wait of waits) {
    const { condition } = wait;
    const its =
      condition.kind === "card"
        ? groups.find((group) => group.cards.some(({ id }) => id === condition.cardId))
        : undefined;
    if (its) its.waits.push(wait);
    else groups.push({ cards: [], routines: [], waits: [wait], taskGone: false });
  }
  return groups;
}

const cardAt = (card: BoardCard) => card.completedAt ?? card.startedAt ?? card.createdAt;
const runAt = (run: RoutineRun) => run.endedAt ?? run.startedAt;
const newest = (times: readonly (number | null | undefined)[]) => {
  const known = times.filter((at): at is number => typeof at === "number");
  return known.length > 0 ? Math.max(...known) : null;
};

function toMatter(access: Access, group: Group, runs: ReadonlyMap<string, Runs>): Matter | null {
  const { cards, routines, waits, taskGone } = group;
  const [card] = cards;
  const [routine] = routines;
  const [wait] = waits;
  const named =
    card && cards.length === 1
      ? { key: `card:${card.id}`, title: card.title }
      : routine
        ? { key: `routine:${routine.id}`, title: routine.name }
        : wait
          ? { key: `wait:${wait.id}`, title: wait.label }
          : null;
  if (!named) return null;
  const said = [
    ...cards.map((each) => ({ text: each.summary, at: cardAt(each) })),
    ...routines.flatMap(({ id }) =>
      (runs.get(id)?.runs ?? []).map((run) => ({ text: run.output, at: runAt(run) })),
    ),
  ]
    .flatMap(({ text, at }) => (text && at !== null ? [{ text, at }] : []))
    .sort((a, b) => b.at - a.at);
  const open =
    cards.some(({ status }) => status !== "done") ||
    waits.some(({ endedAt }) => endedAt === null) ||
    // One that only followed a task that is gone has nothing left to follow.
    routines.some((each) => each.status !== "done" && !(taskGone && looksAt(each) === null));
  return {
    ...named,
    latest: said[0] ?? null,
    at: newest([
      said[0]?.at,
      ...cards.map(cardAt),
      ...routines.map(({ lastRun, createdAt }) => lastRun?.at ?? createdAt),
      ...waits.map(({ endedAt, createdAt }) => (endedAt ?? createdAt).getTime()),
    ]),
    cards: cards.map(({ id, title, status, until }) => ({ id, title, status, until })),
    routines: routines.map((each) => ({
      id: each.id,
      name: each.name,
      review: each.review,
      status: each.status,
      running: each.running,
      nextRunAt: each.nextRunAt,
      looksAt: looksAt(each),
      failing: each.failing !== null,
      looks: runs.get(each.id)?.looks ?? null,
    })),
    waits: waits
      .filter(({ endedAt }) => endedAt === null)
      .map((row) => ({ ...toWait(access, row), botId: row.botId, topic: row.topic })),
    over: open
      ? null
      : taskGone || waits.some(({ end }) => end === "gone")
        ? "gone"
        : cards.length > 0 || routines.length > 0
          ? "done"
          : "ended",
    taskGone,
  };
}

async function read(source: Reader, botId: string, now: number) {
  const { access } = source;
  const gives = access.may(botId, "assign");
  const origins = new Map<string, CardOrigin>();
  const [board, listed, waits] = await Promise.all([
    gives ? companyBoard(source, origins) : null,
    gives ? listRoutines(source, botId).then(({ listing }) => listing) : null,
    readWaits(source, botId, now),
  ]);
  const seen = board ? boardFor(access, board).columns.flatMap(({ cards }) => cards) : [];
  const routines = listed?.routines ?? [];
  const sessionOf = (card: BoardCard) => origins.get(card.id)?.session;
  const sessions = seen
    .toSorted((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
    .flatMap((card) => sessionOf(card) ?? []);
  const { runs, made } = await readRuns(
    source,
    botId,
    {
      // Those that watch something come first where a Bot has more than one read takes.
      routines: routines
        .toSorted((a, b) => Number(looksAt(a) === null) - Number(looksAt(b) === null))
        .slice(0, hermesRoutines.FOLLOWED_ROUTINES)
        .map(({ id }) => id),
      sessions: [...new Set(sessions)].slice(0, hermesRoutines.FOLLOWED_SESSIONS),
      newest: LATEST_RUNS,
    },
    now,
  );
  const words = new Map(routines.map(({ id, instruction }) => [id, cardWords(instruction)]));
  const linked = new Map(
    routines.map(({ id }) => [
      id,
      new Set(
        seen
          .filter((card) => {
            const session = sessionOf(card);
            if (session && made[session] === id) return true;
            const named = words.get(id) ?? [];
            const own = origins.get(card.id)?.cardId;
            return named.includes(card.id) || (own !== undefined && named.includes(own));
          })
          .map((card) => card.id),
      ),
    ]),
  );
  const since = now - FOLLOWING_DAYS * DAY_MS;
  const recent = seen.filter(
    (card) => card.status !== "done" || (card.completedAt !== null && card.completedAt >= since),
  );
  const partial = [...(board?.offline ?? []), ...(listed?.offline ?? [])].length > 0;
  // A board that did not answer says nothing about which cards are gone.
  const known = partial
    ? new Set<string>()
    : await onceKnown(source.db, [...words.values()].flat());
  const here = new Set(
    (board?.columns ?? [])
      .flatMap(({ cards }) => cards)
      .flatMap(({ id }) => [id, origins.get(id)?.cardId ?? id]),
  );
  const lost = ({ id }: Routine) =>
    (words.get(id) ?? []).some((word) => known.has(word) && !here.has(word));
  const follows = (routine: Routine) => {
    if (routine.status === "done" && (routine.lastRun?.at ?? 0) < since) return false;
    const its = linked.get(routine.id);
    return looksAt(routine) !== null || recent.some(({ id }) => its?.has(id)) || lost(routine);
  };
  const followed = routines.filter(follows);
  const cards = recent.filter(
    (card) => holderOf(card) === botId || followed.some(({ id }) => linked.get(id)?.has(card.id)),
  );
  const groups = grouped(cards, followed, waits, ({ id }) => linked.get(id) ?? new Set());
  for (const group of groups)
    group.taskGone = group.cards.length === 0 && group.routines.some(lost);
  return { groups, runs, partial };
}

/** What the Bot follows, the newest change first, and what ended in the last days. */
export async function following(source: Reader, botId: string, now: number): Promise<Following> {
  source.access.require(botId, "see");
  const { groups, runs, partial } = await read(source, botId, now);
  const matters = groups
    .flatMap((group) => toMatter(source.access, group, runs) ?? [])
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return {
    matters: [
      ...matters.filter(({ over }) => over === null),
      ...matters.filter(({ over }) => over !== null).slice(0, OVER_SHOWN),
    ],
    partial,
  };
}

/** The runs that say something of a matter; one that found nothing is only counted. */
const TELLS: ReadonlySet<RoutineRun["outcome"]> = new Set([
  "running",
  "ok",
  "failed",
  "stopped",
  "cut",
  "undelivered",
  "unchecked",
]);

/** What happened in the matter a card, routine or wait belongs to, the newest first. */
export async function matterHistory(
  source: Reader,
  { botId, matter }: { botId: string; matter: string },
  now: number,
): Promise<MatterEntry[]> {
  source.access.require(botId, "see");
  const { groups } = await read(source, botId, now);
  const [kind, id] = [matter.slice(0, matter.indexOf(":")), matter.slice(matter.indexOf(":") + 1)];
  const group = groups.find(({ cards, routines, waits }) =>
    (kind === "card" ? cards : kind === "routine" ? routines : waits).some(
      (part) => part.id === id,
    ),
  );
  if (!group) throw new ORPCError("NOT_FOUND");
  const [views, { runs }] = await Promise.all([
    Promise.all(group.cards.map((card) => cardFor(source, card.id))),
    readRuns(
      source,
      botId,
      {
        routines: group.routines.map((routine) => routine.id),
        sessions: [],
        newest: hermesRoutines.FOLLOWED_RUNS,
      },
      now,
    ),
  ]);
  const entries: MatterEntry[] = [
    ...views.flatMap((card) =>
      card.history.map((event) => ({
        kind: "card" as const,
        at: event.at,
        cardId: card.id,
        event,
      })),
    ),
    ...[...runs].flatMap(([routineId, read]) =>
      read.runs.flatMap((run) => {
        const at = runAt(run);
        return at !== null && TELLS.has(run.outcome)
          ? [{ kind: "run" as const, at, routineId, run }]
          : [];
      }),
    ),
    ...group.waits.flatMap((row) => {
      const of = { kind: "wait" as const, id: row.id, label: row.label };
      return [
        { ...of, at: row.createdAt.getTime(), end: null },
        ...(row.endedAt && row.end ? [{ ...of, at: row.endedAt.getTime(), end: row.end }] : []),
      ];
    }),
  ];
  return entries.sort((a, b) => b.at - a.at).slice(0, HISTORY);
}
