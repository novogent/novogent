import { randomBytes, randomUUID } from "node:crypto";

import { kanban } from "@novogent/hermes";
import {
  boardRoute,
  workLink,
  type CardHandoff,
  type CardLocation,
} from "@novogent/db/schema/goals";
import { planPart } from "@novogent/db/schema/work-plans";
import { ORPCError } from "@orpc/server";
import { and, eq } from "drizzle-orm";
import {
  BOARD_COLUMNS,
  cardStatusSchema,
  type Board,
  type BoardCard,
  type CardHandling,
  type CardPriority,
  type CardView,
} from "../schemas/board";
import type { Access } from "../access/access";
import {
  askerId,
  authorityOf,
  keepingMark,
  recordAuthority,
  type Asker,
} from "../access/authority";
import { seesCard } from "../access/filters";
import { runBoardAction } from "./ability-dispatch";
import { activeBinding, BindingError } from "./bindings";
import {
  boardDesk,
  CheckRefused,
  CardGone,
  CardRefused,
  LinkRefused,
  presentCard,
  PRIORITY,
  stepBefore,
  toCard,
  touchedAt,
} from "./board";
import type { BoardAction, BoardResult } from "./board-actions";
import { askedPulses, changesOf, changesView, pulseOf, quietOf } from "./card-runs";
import {
  atWorkOn,
  checksWithMaker,
  makerOf,
  returnsToMaker,
  setCheck,
  setMaker,
  withCheck,
} from "./checks";
import { joinBody, splitBody } from "./done-when";
import { countSends } from "./earlier-sends";
import { directoryOf, historicalOwners } from "./identity";
import { companyHomes, type CompanySource } from "./installations";
import { planMarks } from "./plan-marks";
import { locateProfile } from "./profile-dispatch";

type Route = typeof boardRoute.$inferSelect;
type Home = Awaited<ReturnType<typeof companyHomes>>[number];

export function boardValue<T>(outcome: { value: T } | { error: string }): T {
  if ("value" in outcome) return outcome.value;
  if (outcome.error === "NOT_FOUND") throw new CardGone("");
  if (outcome.error === "REFUSED") throw new CardRefused("");
  throw new ORPCError("SERVICE_UNAVAILABLE");
}

export async function onBoard(
  source: CompanySource,
  home: Home,
  action: BoardAction,
  botId?: string,
): Promise<BoardResult> {
  const id = botId ?? home.target;
  if (!id || (await activeBinding(source.db, id)).installationId !== home.id)
    throw new BindingError("mismatch");
  return runBoardAction(source, id, action);
}

async function homeOf(source: CompanySource, id?: string) {
  const home = (await companyHomes(source.db)).find((row) => (id ? row.id === id : row.primary));
  if (!home) throw new BindingError("unreachable");
  return home;
}

async function findRoute(source: CompanySource, id: string) {
  const [row] = await source.db.select().from(boardRoute).where(eq(boardRoute.id, id));
  if (row) return row;
  if (!kanban.CARD_ID.test(id)) throw new CardGone(id);
  const primary = await homeOf(source);
  const current = await onBoard(source, primary, { op: "readCard", id });
  if (current.op !== "readCard" || boardValue(current.outcome)?.id !== id) throw new CardGone(id);
  return registerCard(source, primary, id);
}

/** Never resolve a company reference by trying a local card of the same name on another board. */
export async function registerCard(
  source: CompanySource,
  home: Home,
  cardId: string,
): Promise<Route> {
  const location = and(eq(boardRoute.installationId, home.id), eq(boardRoute.cardId, cardId));
  const [existing] = await source.db.select().from(boardRoute).where(location);
  if (existing) return existing;
  const id = home.primary ? cardId : "c~" + randomBytes(16).toString("hex");
  await source.db
    .insert(boardRoute)
    .values({ id, installationId: home.id, cardId })
    .onConflictDoNothing();
  const [route] = await source.db.select().from(boardRoute).where(location);
  if (!route) throw new CardRefused(cardId);
  return route;
}

/** A worker or a plugin names a card only within the installation that authenticated it. */
export async function workerCardId(source: CompanySource, botId: string, native: string) {
  if (!kanban.CARD_ID.test(native)) throw new CardGone(native);
  const binding = await activeBinding(source.db, botId);
  const home = await homeOf(source, binding.installationId);
  const { index, hidden } = await boardRouteSnapshot(source);
  const key = home.id + "/" + native;
  if (hidden.has(key)) throw new CardGone(native);
  const current = index.get(key);
  if (current) {
    if (current.handoff) throw new CardRefused(native);
    return current.id;
  }
  const result = await onBoard(source, home, { op: "readCardDetail", id: native }, botId);
  if (result.op !== "readCardDetail") throw new BindingError("mismatch");
  const item = boardValue(result.outcome)?.task;
  if (!item || item.id !== native) throw new CardGone(native);
  const fresh = await boardRouteSnapshot(source);
  if (
    fresh.hidden.has(key) ||
    fresh.index.get(key)?.handoff ||
    (item.idempotency_key && fresh.pending.has(item.idempotency_key))
  )
    throw new CardRefused(native);
  return (await registerCard(source, home, native)).id;
}

/** The card as Hermes keeps it, with its events and runs, and the computer it lies on. */
export const nativeCard = async (source: CompanySource, id: string) =>
  detailAt(source, await findRoute(source, id));

async function detailAt(source: CompanySource, where: CardLocation) {
  const home = await homeOf(source, where.installationId);
  const out = await onBoard(source, home, { op: "readCardDetail", id: where.cardId });
  if (out.op !== "readCardDetail") throw new BindingError("mismatch");
  const detail = boardValue(out.outcome);
  if (!detail) throw new CardGone(where.cardId);
  if (detail.task.id !== where.cardId) throw new BindingError("mismatch");
  return { home, detail };
}
async function viewAt(source: CompanySource, where: CardLocation) {
  const { home, detail } = await detailAt(source, where);
  const names = new Set<string>();
  const assignee = detail.task.assignee;
  if (assignee) names.add(assignee);
  let at: number | undefined;
  for (const event of detail.events) {
    const profile = event.payload?.assignee;
    if (event.kind !== "assigned" || typeof profile !== "string") continue;
    names.add(profile);
    if (profile === assignee) at = Math.max(at ?? 0, event.created_at);
  }
  const owner = await historicalOwners(
    { directory: directoryOf(source.db), installationId: home.id },
    names,
  );
  const card = presentCard(detail, owner, at);
  for (const link of card.links) link.id = (await registerCard(source, home, link.id)).id;
  if (assignee && !card.botId) card.leftBy = null;
  const began = Math.max(0, ...(detail.runs ?? []).map((run) => run.started_at)) * 1000;
  return { card, handed: kanban.handedToReview(detail), touched: touchedAt(detail), began };
}

/** How long a card up next stays without a word before it asks what to do with it. */
export const UNTOUCHED_MS = 21 * 24 * 60 * 60_000;
/** Another program can touch a card too, so what was read is read again after a while. */
const TOUCH_KEPT_MS = 10 * 60_000;
const touches = new WeakMap<CompanySource["db"], Map<string, { at: number; read: number }>>();

/** Only a card up next that is old enough can have been left alone that long. */
const mayBeLeft = (card: BoardCard, now: number) =>
  card.status === "ready" && !card.transferTo && now - (card.createdAt ?? now) >= UNTOUCHED_MS;

/**
 * Marks the cards up next that nobody touched for three weeks. Hermes's board does not say when a
 * card last changed, so an old one is read by itself. Every read of a card keeps that moment, and
 * every change of one here ends with a read.
 */
async function withUntouched(source: CompanySource, cards: BoardCard[], now: number) {
  await Promise.all(
    cards
      .filter((card) => mayBeLeft(card, now))
      .map(async (card) => {
        const known = touches.get(source.db)?.get(card.id);
        const at =
          known && now - known.read < TOUCH_KEPT_MS
            ? known.at
            : await companyCard(source, card.id).then(
                ({ untouchedSince }) => untouchedSince ?? now,
                () => now,
              );
        if (now - at >= UNTOUCHED_MS) card.untouchedSince = at;
      }),
  );
}
export async function companyCard(source: CompanySource, id: string): Promise<CardView> {
  const row = await findRoute(source, id);
  const { card: read, handed, touched, began } = await viewAt(source, row);
  const [changed, pulse] = await Promise.all([changesOf(source.db, id), pulseOf(source.db, id)]);
  const current = await withCheck(
    source.db,
    { ...read, id },
    row.installationId,
    changed.at(-1)?.at,
  );
  current.sends = await countSends(source.db, { kind: "card", id });
  if (changed.length > 0) current.changes = changesView(changed);
  const quiet = quietOf(current, pulse);
  if (quiet) current.quiet = quiet;
  // A number counts on this board only, and one written after the run was last heard is a later one.
  for (const comment of current.comments)
    if (pulse && comment.id <= (pulse.readThrough ?? 0) && comment.at <= pulse.heardAt.getTime())
      comment.read = true;
  // Hermes keeps the words of whoever finished the card, which is the Bot that checked it.
  if (current.maker && handed) current.result = handed;
  if (row.handoff) {
    current.transferTo = row.handoff.botId;
    current.status = "scheduled";
    current.botId = null;
  }
  if (!current.botId && current.leftBy === undefined && row.leftBy) current.leftBy = row.leftBy;
  const sources = await Promise.allSettled(
    row.previous.map((previous) => viewAt(source, previous)),
  );
  const earlier = sources.flatMap((result) =>
    result.status === "fulfilled" ? [result.value.card] : [],
  );
  if (earlier.length !== sources.length) current.historyIncomplete = true;
  current.history = earlier.flatMap((item) => item.history).concat(current.history);
  current.comments = earlier.flatMap((item) => item.comments).concat(current.comments);
  // Whoever starts on a card is given every comment it has.
  for (const comment of current.comments) if (comment.at <= began) comment.read = true;
  // Numeric history IDs are only unique on one native board.
  if (row.previous.length) {
    current.comments.forEach((comment, index) => {
      comment.id = index + 1;
    });
    current.history.forEach((event, index) => {
      event.id = index + 1;
    });
  }
  current.commentCount = current.comments.length;
  const now = Date.now();
  const kept = touches.get(source.db) ?? new Map<string, { at: number; read: number }>();
  touches.set(source.db, kept);
  if (mayBeLeft(current, now)) {
    kept.set(id, { at: touched, read: now });
    if (now - touched >= UNTOUCHED_MS) current.untouchedSince = touched;
  } else kept.delete(id);
  return current;
}

/** The boards a card lies and lay on, with its own id on each. */
export async function cardPlaces(source: CompanySource, id: string): Promise<CardLocation[]> {
  const { installationId, cardId, previous } = await findRoute(source, id);
  return [{ installationId, cardId }, ...previous];
}

/** The company's id of each card by `installation/card`, for the boards it lies and lay on alike. */
export async function cardsByPlace({ db }: Pick<CompanySource, "db">) {
  const routes = await db.select().from(boardRoute);
  return new Map(
    routes.flatMap(({ id, installationId, cardId, previous, handoff }) =>
      [
        { installationId, cardId },
        ...previous,
        ...(handoff?.stagedId
          ? [{ installationId: handoff.installationId, cardId: handoff.stagedId }]
          : []),
      ].map((place): [string, string] => [`${place.installationId}/${place.cardId}`, id]),
    ),
  );
}

/**
 * How long Bots worked on a card and how long it stood without one so far, in ms. A board out of
 * reach throws, because a part of the time would read as all of it.
 */
export async function cardTime(
  source: CompanySource,
  places: readonly CardLocation[],
  now = Date.now(),
): Promise<{ worked: number; waited: number }> {
  const details = await Promise.all(places.map((place) => detailAt(source, place)));
  const [here] = details;
  if (!here) return { worked: 0, waited: 0 };
  const { task, events } = here.detail;
  // An archived card stopped waiting at the last thing that happened to it.
  const over =
    task.completed_at ??
    (task.status === "archived" ? Math.max(0, ...events.map((event) => event.created_at)) : null);
  const until = over ? over * 1000 : now;
  const since = Math.min(
    ...details.map(({ detail }) => (detail.task.created_at ?? 0) * 1000 || until),
  );
  const worked = details
    .flatMap(({ detail }) => detail.runs ?? [])
    .reduce(
      (sum, run) =>
        sum + Math.max(0, (run.ended_at ? run.ended_at * 1000 : until) - run.started_at * 1000),
      0,
    );
  return { worked, waited: Math.max(0, until - since - worked) };
}

export type Reader = CompanySource & { access: Access };

/** A card without its links to cards the caller may not see; one that cannot be read is left out. */
export async function linksFor(source: Reader, card: CardView): Promise<CardView> {
  const seen = await Promise.all(
    card.links.map((link) =>
      companyCard(source, link.id).then(
        (linked) => seesCard(source.access, linked),
        () => false,
      ),
    ),
  );
  return { ...card, links: card.links.filter((_, index) => seen[index]) };
}

/** A card the caller may see; any other reads as gone, like one that never was. */
export async function cardFor(source: Reader, id: string) {
  const card = await companyCard(source, id);
  if (!seesCard(source.access, card)) throw new CardGone(id);
  return card;
}

/** A card put off until a moment that has passed would come back at once, which nobody asks for. */
function refusePast(until: number | undefined) {
  if (until !== undefined && until <= Date.now())
    throw new ORPCError("BAD_REQUEST", { message: "Pick a time that has not passed." });
}

/** The board's own id of a card another one there waits for; Hermes links cards of one board only. */
async function cardOn(source: CompanySource, home: Home, id: string): Promise<string> {
  const row = await findRoute(source, id);
  if (row.handoff) throw new CardRefused(id);
  if (row.installationId !== home.id) throw new LinkRefused("elsewhere");
  return row.cardId;
}

/** Refuses a Bot that cannot check the card: its own maker, one elsewhere, or with nothing to check. */
async function requireChecker(
  source: CompanySource,
  installationId: string,
  { checker, maker, lines }: { checker: string; maker: string | null; lines: readonly string[] },
) {
  if (lines.length === 0) throw new CheckRefused("lines");
  if (checker === maker) throw new CheckRefused("self");
  if ((await activeBinding(source.db, checker)).installationId !== installationId)
    throw new CheckRefused("elsewhere");
}

/** Whether nobody works on the card any more: done, put away or gone. A board out of reach throws. */
export async function cardEnded(source: CompanySource, id: string): Promise<boolean> {
  try {
    const { status } = await companyCard(source, id);
    return status === "done" || status === "archived";
  } catch (error) {
    if (error instanceof CardGone) return true;
    throw error;
  }
}

export async function createCompanyCard(
  source: CompanySource,
  input: {
    botId: string | null;
    title: string;
    body: string;
    /** What its Bot is told to do before it asks; a line in the words counts when this is left out. */
    handling?: CardHandling;
    /** What done means, one line each, and the Bot that checks the work against it. */
    doneWhen?: readonly string[];
    checkedBy?: string | null;
    goalMode: boolean;
    priority?: CardPriority;
    /** No Bot starts it before this moment (ms). */
    until?: number;
    /** Company ids of the cards it waits for, on the board it is made on. */
    waitsOn?: readonly string[];
    /** Its files are attached next, so no Bot starts it until it is moved on. */
    filesFollow?: boolean;
    idempotencyKey?: string;
  },
  /** The account whose rights the card's worker acts with; null for nobody. */
  askedBy: Asker,
) {
  const { botId, priority, until, waitsOn, filesFollow, doneWhen, checkedBy, handling, ...rest } =
    input;
  refusePast(until);
  const home = await homeOf(
    source,
    botId ? (await activeBinding(source.db, botId)).installationId : undefined,
  );
  const typed = splitBody(rest.body);
  const lines = doneWhen ?? typed.doneWhen;
  if (checkedBy) await requireChecker(source, home.id, { checker: checkedBy, maker: botId, lines });
  const fields = { ...rest, body: joinBody(typed.body, lines, handling ?? typed.handling) };
  const parents = await Promise.all((waitsOn ?? []).map((id) => cardOn(source, home, id)));
  // A Bot takes a card the moment it holds it, so one that waits is given to it only once parked.
  const parks = until !== undefined || filesFollow === true;
  const answer = await onBoard(
    source,
    home,
    {
      op: "createCard",
      ...fields,
      ...(priority ? { priority: PRIORITY[priority] } : {}),
      ...(parents.length ? { parents } : {}),
      assign: !!botId && !parks,
    },
    botId ?? undefined,
  );
  if (answer.op !== "createCard") throw new BindingError("mismatch");
  const card = boardValue(answer.outcome);
  const ref = await registerCard(source, home, card.id);
  await recordAuthority(source.db, { kind: "card", cardId: ref.id }, askedBy);
  // Before the dispatcher is told of the card: its Bot reads on its first turn who checks the work.
  if (checkedBy) await setCheck(source.db, ref.id, checkedBy);
  if (parks)
    try {
      await update(source, home, card.id, {
        status: "scheduled",
        blockReason: until === undefined ? "Its files are on the way." : kanban.untilReason(until),
      });
      if (botId) await update(source, home, card.id, { assign: true }, botId);
    } catch (error) {
      // Whoever asked is told it was not made, so half of it must not stay on the board.
      await update(source, home, card.id, { status: "archived" }).catch(() => undefined);
      throw error;
    }
  boardDesk(source).changed();
  if (!parks && card.status === "ready")
    await onBoard(source, home, { op: "dispatchNow" }).catch(() => undefined);
  return companyCard(source, ref.id);
}

const changes = new WeakMap<CompanySource["db"], Map<string, Promise<void>>>();
async function serialize<T>(source: CompanySource, id: string, run: () => Promise<T>): Promise<T> {
  const keys = changes.get(source.db) ?? new Map<string, Promise<void>>();
  changes.set(source.db, keys);
  const previous = keys.get(id);
  const gate = Promise.withResolvers<void>();
  keys.set(id, gate.promise);
  await previous;
  try {
    return await run();
  } finally {
    if (keys.get(id) === gate.promise) keys.delete(id);
    gate.resolve();
    boardDesk(source).changed();
  }
}

export function withCompanyCard<T>(
  source: CompanySource,
  id: string,
  run: (home: Home, cardId: string) => Promise<T>,
): Promise<T> {
  return serialize(source, id, async () => {
    const row = await findRoute(source, id);
    if (row.handoff) throw new CardRefused(id);
    return run(await homeOf(source, row.installationId), row.cardId);
  });
}

/**
 * Makes `askedBy` the person the card runs for. Whoever's chat followed it until now hears no more
 * of it, because what it does from here on is somebody else's request.
 */
export async function handTo(
  source: CompanySource,
  home: Home,
  card: { id: string; cardId: string },
  askedBy: Asker,
): Promise<void> {
  const work = { kind: "card", cardId: card.id } as const;
  if ((await authorityOf(source.db, work)) !== askerId(askedBy)) {
    const ended = await onBoard(source, home, { op: "unfollow", id: card.cardId });
    if (ended.op !== "unfollow") throw new BindingError("mismatch");
    boardValue(ended.outcome);
  }
  await recordAuthority(source.db, work, askedBy);
}

/** The card goes on with the words of `askedBy`, so from now on it runs with their rights. */
export const takeOver = (source: CompanySource, id: string, askedBy: Asker) =>
  withCompanyCard(source, id, (home, cardId) => handTo(source, home, { id, cardId }, askedBy));

type Patch = Extract<BoardAction, { op: "updateCard" }>["patch"];

/** Changes a card where it lies, by Hermes's own id. */
export async function update(
  source: CompanySource,
  home: Home,
  id: string,
  patch: Patch,
  botId?: string,
) {
  const result = await onBoard(source, home, { op: "updateCard", id, patch }, botId);
  if (result.op !== "updateCard") throw new BindingError("mismatch");
  const item = boardValue(result.outcome);
  if (!item) throw new CardGone(id);
  if (item.id !== id) throw new BindingError("mismatch");
  return item;
}

/** The card as it stands after a change; `nudge` has Hermes look for a Bot to start it. */
export async function refreshed(source: CompanySource, id: string, home: Home, nudge = false) {
  const card = await companyCard(source, id);
  if (nudge && card.status === "ready")
    await onBoard(source, home, { op: "dispatchNow" }).catch(() => undefined);
  return card;
}

/**
 * Hermes gives a card blocked during a check back to the checker when it is released. When it is the
 * Bot that did the work that goes on, this gives it the card.
 */
export async function leaveCheck(source: CompanySource, home: Home, id: string, native: string) {
  const { detail } = await nativeCard(source, id);
  if (detail.task.status === "review" && (await returnsToMaker(source.db, id, detail)))
    await update(source, home, native, { status: "ready" });
}

export function moveCard(
  source: CompanySource,
  input: { id: string; to: NonNullable<Patch["status"]>; reason?: string; until?: number },
  person: string,
  askedBy: Asker,
) {
  refusePast(input.until);
  return withCompanyCard(source, input.id, async (home, id) => {
    const before = await companyCard(source, input.id);
    // Whoever sends a card on has its Bot start, so it starts for them.
    if (input.to === "ready" || input.to === "todo")
      await handTo(source, home, { id: input.id, cardId: id }, askedBy);
    const step = stepBefore(before.status, input.to);
    if (step) await update(source, home, id, { status: step });
    const words = input.reason?.trim() || undefined;
    const reason =
      input.to === "scheduled" && input.until !== undefined
        ? kanban.untilReason(input.until, words)
        : words;
    await update(source, home, id, {
      status: input.to,
      ...((input.to === "blocked" || input.to === "scheduled") && reason
        ? { blockReason: reason }
        : {}),
      ...(input.to === "done"
        ? { result: reason ?? before.result, summary: `Marked done on the board by ${person}.` }
        : {}),
    });
    if (input.to === "ready") await leaveCheck(source, home, input.id, id);
    // Somebody took the card up by itself, so a stop of its plan holds it no more.
    await source.db.update(planPart).set({ held: null }).where(eq(planPart.cardId, input.id));
    return refreshed(source, input.id, home, true);
  });
}

export function commentCard(
  source: CompanySource,
  input: { id: string; text: string },
  author: string,
  askedBy: string,
) {
  return withCompanyCard(source, input.id, async (home, id) => {
    // Its worker reads a comment as an instruction, and must not follow it with another's rights.
    const asker = await keepingMark(source.db, { kind: "card", cardId: input.id }, askedBy);
    await handTo(source, home, { id: input.id, cardId: id }, asker);
    const reply = await onBoard(source, home, { op: "comment", id, body: input.text, author });
    if (reply.op !== "comment") throw new BindingError("mismatch");
    boardValue(reply.outcome);
    return companyCard(source, input.id);
  });
}

/**
 * What a card asks for once `input` is changed on it, and who checks it then. Refuses an idle check,
 * and another check or other lines from `bots` when one of them does the work or did.
 */
export async function wordsOf(
  source: CompanySource,
  home: Home,
  card: CardView,
  input: {
    body?: string;
    handling?: CardHandling;
    doneWhen?: readonly string[];
    checkedBy?: string | null;
  },
  bots: readonly string[] = [],
) {
  const typed = splitBody(input.body ?? card.body);
  const lines = input.doneWhen ?? (typed.doneWhen.length > 0 ? typed.doneWhen : card.doneWhen);
  const manner = input.handling ?? (typed.handling === "handle" ? card.handling : typed.handling);
  const checker = input.checkedBy === undefined ? (card.check?.botId ?? null) : input.checkedBy;
  const otherCheck = card.check !== null && checker !== card.check.botId;
  // Terms somebody set stay; a first check or first lines from the Bot itself only add to them.
  const otherLines = card.doneWhen.length > 0 && card.doneWhen.join("\n") !== lines.join("\n");
  if ((otherCheck || otherLines) && (await boundBy(source, card, bots)))
    throw new CheckRefused("own");
  if (checker && input.checkedBy !== undefined)
    await requireChecker(source, home.id, { checker, maker: card.maker ?? card.botId, lines });
  else if (checker && lines.length === 0) throw new CheckRefused("lines");
  return { body: typed.body, lines, manner, checker };
}

export function editCard(
  source: CompanySource,
  input: {
    id: string;
    title?: string;
    body?: string;
    priority?: CardPriority;
    handling?: CardHandling;
    doneWhen?: readonly string[];
    checkedBy?: string | null;
  },
  askedBy: Asker,
  bots?: readonly string[],
) {
  const { title, body, priority, handling, doneWhen, checkedBy } = input;
  return withCompanyCard(source, input.id, async (home, id) => {
    const words = (body ?? handling ?? doneWhen) !== undefined;
    const card = words || checkedBy !== undefined ? await companyCard(source, input.id) : null;
    const next = card && (await wordsOf(source, home, card, input, bots));
    // Before the change: a worker that starts meanwhile must not carry new words with old rights.
    if (title !== undefined || words || checkedBy !== undefined)
      await handTo(source, home, { id: input.id, cardId: id }, askedBy);
    if (card && next && checkedBy !== undefined)
      await changeChecker(source, home, id, card, next.checker);
    const patch = {
      title,
      ...(words && next ? { body: joinBody(next.body, next.lines, next.manner) } : {}),
      ...(priority ? { priority: PRIORITY[priority] } : {}),
    };
    if (Object.values(patch).some((value) => value !== undefined))
      await update(source, home, id, patch);
    return companyCard(source, input.id);
  });
}

/** Changes who checks a card, and gives it to them when it already lies with the check. */
export async function changeChecker(
  source: CompanySource,
  home: Home,
  native: string,
  card: CardView,
  checker: string | null,
) {
  if (card.maker) {
    if (["running", "done", "archived"].includes(card.status)) throw new CardRefused(card.id);
    await update(source, home, native, { assign: true }, checker ?? card.maker);
    // With nobody to check it, the Bot that did the work ends it.
    if (!checker && card.status === "review")
      await update(source, home, native, { status: "ready" });
  }
  await setCheck(source.db, card.id, checker);
}

/** Every Bot the board says the card was given to or taken from, on each board it lay on. */
async function holdersOf(source: CompanySource, id: string): Promise<ReadonlySet<string>> {
  const held = new Set<string>();
  for (const place of await cardPlaces(source, id)) {
    const { detail } = await detailAt(source, place);
    const given = detail.events
      .filter(({ kind }) => kind === "created" || kind === "assigned")
      .flatMap(({ payload, created_at: at }) =>
        [payload?.assignee, payload?.from].flatMap((name) =>
          typeof name === "string" ? [{ name, at: at * 1000 }] : [],
        ),
      );
    const owner = await historicalOwners(
      { directory: directoryOf(source.db), installationId: place.installationId },
      new Set(given.map(({ name }) => name)),
    );
    for (const { name, at } of given) {
      const botId = owner(name, at);
      if (botId) held.add(botId);
    }
  }
  return held;
}

/**
 * Whether one of `bots`, those behind a call, works on the card or had it before. A Bot that gives
 * its card away for a moment is not free of the check on it.
 */
export const boundBy = async (
  source: CompanySource,
  card: CardView,
  bots: readonly string[],
): Promise<boolean> => {
  if (bots.length === 0) return false;
  if (atWorkOn(card, bots)) return true;
  const held = await holdersOf(source, card.id);
  return bots.some((botId) => held.has(botId));
};

/** Runs `change` on a card and the one it waits on, the card already handed to `askedBy`. */
function withWait<T>(
  source: CompanySource,
  input: { id: string; waitsOn: string },
  askedBy: Asker,
  change: (home: Home, cardId: string, waitsOn: string) => Promise<T>,
): Promise<T> {
  return withCompanyCard(source, input.id, async (home, id) => {
    const waitsOn = await cardOn(source, home, input.waitsOn);
    await handTo(source, home, { id: input.id, cardId: id }, askedBy);
    return change(home, id, waitsOn);
  });
}

/**
 * Makes a card wait until another of the same board is done. Its worker reads the other's result
 * then, so it does with the rights of `askedBy`.
 */
export function linkCard(
  source: CompanySource,
  input: { id: string; waitsOn: string },
  askedBy: Asker,
) {
  return withWait(source, input, askedBy, async (home, id, waitsOn) => {
    const reply = await onBoard(source, home, { op: "linkCards", id, waitsOn });
    if (reply.op !== "linkCards") throw new BindingError("mismatch");
    const answer = boardValue(reply.outcome);
    if (answer !== "linked") throw new LinkRefused(answer);
    return companyCard(source, input.id);
  });
}

/** Lets a card go on without one it waited for. Its Bot may start at once, so it does for `askedBy`. */
export function unlinkCard(
  source: CompanySource,
  input: { id: string; waitsOn: string },
  askedBy: Asker,
) {
  return withWait(source, input, askedBy, async (home, id, waitsOn) => {
    const reply = await onBoard(source, home, { op: "unlinkCards", id, waitsOn });
    if (reply.op !== "unlinkCards") throw new BindingError("mismatch");
    boardValue(reply.outcome);
    return refreshed(source, input.id, home, true);
  });
}

/** Keeps a file with a card. Its worker follows what it says, so it does with the rights of `askedBy`. */
export function attachToCard(
  source: CompanySource,
  input: { id: string; name: string; type: string; bytes: Uint8Array },
  author: string,
  askedBy: Asker,
) {
  return withCompanyCard(source, input.id, async (home, id) => {
    await handTo(source, home, { id: input.id, cardId: id }, askedBy);
    const { name, type, bytes } = input;
    await attachAt(source, home, id, { name, type, author, data: base64(bytes) });
    return companyCard(source, input.id);
  });
}

const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

async function attachAt(
  source: CompanySource,
  home: Home,
  id: string,
  file: { name: string; type: string; author: string; data: string },
) {
  const reply = await onBoard(source, home, { op: "attachFile", id, ...file });
  if (reply.op !== "attachFile") throw new BindingError("mismatch");
  boardValue(reply.outcome);
}

async function fileAt(source: CompanySource, home: Home, id: string, fileId: number) {
  const reply = await onBoard(source, home, { op: "readFile", id, fileId });
  if (reply.op !== "readFile") throw new BindingError("mismatch");
  return boardValue(reply.outcome);
}

/** The bytes of a file the card holds. */
export async function readCardFile(source: CompanySource, input: { id: string; fileId: number }) {
  const row = await findRoute(source, input.id);
  const home = await homeOf(source, row.installationId);
  return new Uint8Array(
    Buffer.from(await fileAt(source, home, row.cardId, input.fileId), "base64"),
  );
}

/** Takes a file off a card for good. */
export function removeFromCard(source: CompanySource, input: { id: string; fileId: number }) {
  return withCompanyCard(source, input.id, async (home, id) => {
    const reply = await onBoard(source, home, { op: "removeFile", id, fileId: input.fileId });
    if (reply.op !== "removeFile") throw new BindingError("mismatch");
    boardValue(reply.outcome);
    return companyCard(source, input.id);
  });
}

async function checkpoint(source: CompanySource, row: Route, handoff: CardHandoff) {
  const [next] = await source.db
    .update(boardRoute)
    .set({ handoff, revision: row.revision + 1 })
    .where(and(eq(boardRoute.id, row.id), eq(boardRoute.revision, row.revision)))
    .returning();
  if (!next) throw new CardRefused(row.id);
  return next;
}

function transferable(detail: kanban.CardDetail) {
  return (
    !detail.links.parents.length &&
    !detail.links.children.length &&
    !detail.task.scheduled_until &&
    !detail.task.project_id &&
    ["ready", "todo", "blocked", "scheduled"].includes(detail.task.status)
  );
}

type Placed = { home: Home; detail: kanban.CardDetail };

/** Takes a card's files along to its copy on another computer; a retry sends only the missing ones. */
async function copyFiles(source: CompanySource, from: Placed, to: Placed) {
  const held = new Set(to.detail.attachments.map((file) => `${file.size} ${file.filename}`));
  const missing = from.detail.attachments.filter(
    (file) => !held.has(`${file.size} ${file.filename}`),
  );
  if (!missing.length) return;
  // Another Bot can have the same profile name over there, so a Bot goes by its company id.
  const owner = await historicalOwners(
    { directory: directoryOf(source.db), installationId: from.home.id },
    new Set(missing.flatMap((file) => file.uploaded_by ?? [])),
  );
  for (const file of missing) {
    const by = file.uploaded_by ?? "";
    await attachAt(source, to.home, to.detail.task.id, {
      name: file.filename,
      type: file.content_type ?? "",
      author: owner(by, (file.created_at ?? 0) * 1000) ?? by,
      data: await fileAt(source, from.home, from.detail.task.id, file.id),
    });
  }
}

/** A retry recovers an unacknowledged create by key. Only the archived source permits assignment. */
async function handOver(
  source: CompanySource,
  initial: Route,
  to: Home,
  botId: string,
  askedBy: Asker,
) {
  const target = await locateProfile(source, botId);
  if (target.bot.installationId !== to.id) throw new BindingError("mismatch");
  const { home, detail } = await detailAt(source, initial);
  const old = detail.task;
  if (!initial.handoff && !transferable(detail)) throw new CardRefused(initial.id);
  await handTo(source, home, initial, askedBy);
  let handoff = initial.handoff ?? {
    operation: randomUUID(),
    botId,
    installationId: to.id,
    status: old.status,
    stagedId: null,
  };
  if (handoff.botId !== botId || handoff.installationId !== to.id)
    throw new CardRefused(initial.id);
  let row = initial.handoff ? initial : await checkpoint(source, initial, handoff);
  if (old.status !== "archived") {
    if (!transferable(detail)) throw new CardRefused(row.id);
    // Hermes refuses unassignment in the claim transaction if a worker raced this read.
    if (old.assignee || old.status !== "scheduled") {
      const parked = await update(source, home, row.cardId, {
        assign: false,
        status: "scheduled",
        blockReason: "Moving to another board.",
      });
      if (parked.status !== "scheduled" || parked.assignee) throw new CardRefused(row.id);
    }
  } else if (!handoff.stagedId) throw new CardRefused(row.id);

  if (!handoff.stagedId) {
    const reply = await onBoard(
      source,
      to,
      {
        op: "createCard",
        title: old.title,
        body: old.body ?? "",
        assign: false,
        goalMode: old.goal_mode === true,
        priority: old.priority ?? undefined,
        idempotencyKey: handoff.operation,
      },
      botId,
    );
    if (reply.op !== "createCard") throw new BindingError("mismatch");
    const staged = boardValue(reply.outcome);
    if (staged.assignee || staged.idempotency_key !== handoff.operation)
      throw new CardRefused(row.id);
    handoff = { ...handoff, stagedId: staged.id };
    row = await checkpoint(source, row, handoff);
  }
  const id = handoff.stagedId;
  if (!id) throw new CardRefused(row.id);
  const destination = { installationId: to.id, cardId: id };
  const { detail: copy } = await detailAt(source, destination);
  if (
    copy.task.idempotency_key !== handoff.operation ||
    copy.task.title !== old.title ||
    (copy.task.body ?? "") !== (old.body ?? "") ||
    !!copy.task.goal_mode !== !!old.goal_mode ||
    copy.links.parents.length ||
    copy.links.children.length ||
    copy.task.status === "archived"
  )
    throw new CardRefused(row.id);
  const original = await detailAt(source, row);
  const prior = original.detail.task;
  if (prior.status !== "archived") {
    if (
      !transferable(original.detail) ||
      prior.status !== "scheduled" ||
      prior.assignee ||
      copy.task.assignee ||
      prior.title !== old.title ||
      prior.body !== old.body
    )
      throw new CardRefused(row.id);
    await copyFiles(source, { home, detail: original.detail }, { home: to, detail: copy });
    await update(source, home, row.cardId, { status: "archived" });
  }
  if ((await detailAt(source, row)).detail.task.status !== "archived")
    throw new CardRefused(row.id);
  const name = (await target.verify()).profile.name;
  if (!copy.task.assignee) {
    const status = cardStatusSchema.exclude(["running"]).parse(handoff.status);
    if (copy.task.status !== status) {
      const reason = original.detail.events.findLast(
        (event) => event.kind === status && event.payload?.reason !== "Moving to another board.",
      )?.payload?.reason;
      const prepared = await update(source, to, id, {
        status,
        blockReason: typeof reason === "string" ? reason : undefined,
      });
      if (prepared.status !== status || prepared.assignee) throw new CardRefused(row.id);
    }
    await update(source, to, id, { assign: true }, botId);
  }
  const confirmed = await detailAt(source, destination);
  if (
    confirmed.detail.task.assignee !== name ||
    confirmed.detail.task.idempotency_key !== handoff.operation
  )
    throw new CardRefused(row.id);
  await target.verify();
  await source.db.transaction(
    async (tx) => {
      const [saved] = await tx
        .update(boardRoute)
        .set({
          ...destination,
          handoff: null,
          revision: row.revision + 1,
          previous: [...row.previous, { installationId: home.id, cardId: row.cardId }],
        })
        .where(and(eq(boardRoute.id, row.id), eq(boardRoute.revision, row.revision)))
        .returning();
      if (!saved) throw new CardRefused(row.id);
      await tx.update(workLink).set({ assignee: botId }).where(eq(workLink.cardId, row.id));
      await setMaker(tx, row.id, null);
    },
    { behavior: "immediate" },
  );
  return refreshed(source, row.id, to, true);
}

export function assignCard(
  source: CompanySource,
  input: { id: string; botId: string | null },
  askedBy: Asker,
  bots: readonly string[] = [],
) {
  const { botId, id } = input;
  return serialize(source, id, async () => {
    const destination = botId ? (await activeBinding(source.db, botId)).installationId : null;
    const row = await findRoute(source, id);
    if (row.handoff && row.handoff.botId !== botId) throw new CardRefused(id);
    if (botId && destination && destination !== row.installationId)
      return handOver(source, row, await homeOf(source, destination), botId, askedBy);
    const home = await homeOf(source, row.installationId);
    const card = await companyCard(source, id);
    const { botId: holder, status, maker } = card;
    // Hermes refuses this too, but only after the card would have changed hands here.
    if (status === "running") throw new CardRefused(id);
    // A card that lies with its check goes to another checker; its maker stays who it was.
    if (maker && botId) {
      if (botId === maker) throw new CheckRefused("self");
      if (await boundBy(source, card, bots)) throw new CheckRefused("own");
      if (status === "done" || status === "archived") throw new CardRefused(id);
      await setCheck(source.db, id, botId);
    }
    if (botId) await handTo(source, home, row, askedBy);
    else if (holder)
      await source.db.update(boardRoute).set({ leftBy: holder }).where(eq(boardRoute.id, id));
    await update(source, home, row.cardId, { assign: !!botId }, botId ?? undefined);
    if (botId) {
      await source.db.update(workLink).set({ assignee: botId }).where(eq(workLink.cardId, id));
      // The Bot does the work itself now, so an earlier maker must not let it check that work.
      if (!maker) await setMaker(source.db, id, null);
    }
    return refreshed(source, id, home, true);
  });
}

export async function boardRouteSnapshot(source: CompanySource) {
  const routes = await source.db.select().from(boardRoute);
  const hidden = new Set(
    routes
      .flatMap((route) => [
        ...route.previous,
        ...(route.handoff?.stagedId
          ? [{ installationId: route.handoff.installationId, cardId: route.handoff.stagedId }]
          : []),
      ])
      .map((p) => p.installationId + "/" + p.cardId),
  );
  const pending = new Set(routes.flatMap((row) => (row.handoff ? [row.handoff.operation] : [])));
  const index = new Map(routes.map((row) => [row.installationId + "/" + row.cardId, row]));
  return { hidden, pending, index };
}

/** What a reader inside the server learns of a card beside what the board shows. */
export type CardOrigin = { cardId: string; session: string | null };

async function boards(
  source: CompanySource,
  includeArchived: boolean,
  origins?: Map<string, CardOrigin>,
) {
  const homes = await companyHomes(source.db);
  const checks = await checksWithMaker(source.db);
  const pulses = await askedPulses(source.db);
  const parts = await Promise.all(
    homes.map(async (home) => {
      try {
        const result = await onBoard(source, home, {
          op: includeArchived ? "listCards" : "readBoard",
        });
        const rows =
          result.op === "listCards"
            ? boardValue(result.outcome)
            : result.op === "readBoard"
              ? boardValue(result.outcome).columns.flatMap((column) => column.cards)
              : null;
        if (!rows) throw new BindingError("mismatch");
        const names = new Set(rows.flatMap((row) => (row.assignee ? [row.assignee] : [])));
        const owner = await historicalOwners(
          { directory: directoryOf(source.db), installationId: home.id },
          names,
        );
        const { hidden, pending, index } = await boardRouteSnapshot(source);
        const cards: BoardCard[] = [];
        for (const row of rows) {
          const key = home.id + "/" + row.id;
          if (hidden.has(key) || (row.idempotency_key && pending.has(row.idempotency_key)))
            continue;
          const route = index.get(key) ?? (await registerCard(source, home, row.id));
          const card: BoardCard = { ...toCard(owner, row), id: route.id };
          origins?.set(route.id, { cardId: row.id, session: row.session_id ?? null });
          const maker = makerOf(card, checks.get(route.id));
          if (maker) card.maker = maker;
          const quiet = quietOf(card, pulses.get(route.id));
          if (quiet) card.quiet = quiet;
          if (!card.botId) {
            if (row.assignee) card.leftBy = null;
            else if (route.leftBy) card.leftBy = route.leftBy;
          }
          if (route.handoff) {
            card.status = "scheduled";
            card.botId = null;
            card.transferTo = route.handoff.botId;
          }
          cards.push(card);
        }
        // Archived sources no longer appear in the native list. Retain the retry on the company board.
        for (const route of index.values()) {
          if (
            route.installationId !== home.id ||
            !route.handoff ||
            cards.some((card) => card.id === route.id)
          )
            continue;
          const missing = await companyCard(source, route.id).catch(() => null);
          if (missing?.transferTo) cards.push(missing);
        }
        return { id: home.id, cards };
      } catch {
        return { id: home.id, cards: null };
      }
    }),
  );
  return {
    cards: [
      ...new Map(parts.flatMap((part) => part.cards ?? []).map((card) => [card.id, card])).values(),
    ],
    offline: parts.flatMap((part) => (part.cards ? [] : [part.id])),
  };
}

export async function companyWork(source: CompanySource) {
  const { cards, offline } = await boards(source, true);
  if (!cards.length && offline.length) throw new BindingError("unreachable");
  // Finished work stays finished in what is counted from it, wherever its card lies.
  return cards.map(({ id, status, completedAt }) => ({
    id,
    status: status === "archived" && completedAt !== null ? "done" : status,
  }));
}

/** The cards put away, on every board that answers. */
export async function companyArchive(source: CompanySource): Promise<BoardCard[]> {
  const { cards, offline } = await boards(source, true);
  if (!cards.length && offline.length) throw new BindingError("unreachable");
  return cards.filter(({ status }) => status === "archived");
}

/** The board; `origins` is filled with each card's own id there and the session a Bot made it in. */
export async function companyBoard(
  source: CompanySource,
  origins?: Map<string, CardOrigin>,
): Promise<Board> {
  const { cards, offline } = await boards(source, false, origins);
  await withUntouched(source, cards, Date.now());
  const plans = await planMarks(source, cards, offline);
  for (const card of cards) {
    const plan = plans.get(card.id);
    if (plan) card.plan = plan;
  }
  return {
    offline,
    columns: BOARD_COLUMNS.map((status) => ({
      status,
      cards: cards.filter((card) => card.status === status),
    })),
  };
}
