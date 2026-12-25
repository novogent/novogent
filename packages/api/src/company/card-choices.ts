import { randomBytes } from "node:crypto";

import { user } from "@novogent/db/schema/auth";
import { cardChoice } from "@novogent/db/schema/work-plans";
import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { keepingMark, type Asker } from "../access/authority";
import type { CardStatus, CardView } from "../schemas/board";
import {
  cardChoiceSchema,
  choiceUndoSchema,
  type CardChoice,
  type ChoiceSet,
  type ChoiceState,
} from "../schemas/card-choices";
import type { undoCardsInputSchema } from "../schemas/many-cards";
import { BindingError } from "./bindings";
import { boardDesk, CardGone, CardRefused } from "./board";
import {
  boardValue,
  cardFor,
  companyCard,
  handTo,
  linksFor,
  onBoard,
  refreshed,
  withCompanyCard,
  type Reader,
} from "./company-board";
import { changeCards, markOf, moveSeen, undoCards, type Asking } from "./many-cards";

// Choices under a Bot's comment that carry themselves out (ADR-024, rung 1 for the change itself:
// Hermes's board moves, gives and archives the card). A press is a person's own change of the card:
// it starts no model to read an answer, runs with that person's rights and can be taken back.

type Row = typeof cardChoice.$inferSelect;

/** What the choices need to know and do about routines, which their own router owns. */
export interface RoutineSwitch {
  read: (botId: string, routineId: string) => Promise<{ name: string; on: boolean } | null>;
  set: (botId: string, routineId: string, on: boolean) => Promise<void>;
}

/** The card or routine is no longer as the comment found it. */
export class ChoiceStale extends Error {
  override name = "ChoiceStale";
}

export class ChoiceRefused extends Error {
  override name = "ChoiceRefused";
}

const isRoutine = (
  choice: CardChoice,
): choice is Extract<CardChoice, { do: "pauseRoutine" | "resumeRoutine" }> =>
  choice.do === "pauseRoutine" || choice.do === "resumeRoutine";

/** What somebody did to a card; how the Bot's own run ended after its comment is not among them. */
const CHANGES: ReadonlySet<string> = new Set([
  "assigned",
  "started",
  "moved",
  "unblocked",
  "scheduled",
  "sentBack",
  "restarted",
  "edited",
  "archived",
]);
const OVER: ReadonlySet<CardStatus> = new Set(["done", "archived"]);

function changedSince(card: CardView, commentAt: number): boolean {
  // Hermes dates to the second, so the comment's own entry tells what came after it.
  const said = card.history.findLastIndex(
    ({ kind, at }) => kind === "commented" && Math.abs(at - commentAt) < 1000,
  );
  return said < 0
    ? card.history.some(({ kind, at }) => at > commentAt && CHANGES.has(kind))
    : card.history.slice(said + 1).some(({ kind }) => CHANGES.has(kind));
}

/** Whether the card is already as the choice would leave it. */
function already(card: CardView, choice: CardChoice): boolean {
  if (choice.do === "done") return card.status === "done";
  if (choice.do === "start") return card.status === "ready" || card.status === "running";
  if (choice.do === "cancel") return card.status === "archived" && card.completedAt === null;
  if (choice.do === "give") return card.botId === choice.botId;
  return choice.do === "later" && card.status === "scheduled" && card.until === choice.until;
}

async function stateOf(
  source: Reader,
  card: CardView,
  { commentAt }: Pick<Row, "commentAt">,
  choice: CardChoice,
  routines: RoutineSwitch,
): Promise<{ state: ChoiceState; routine: string | null }> {
  if (isRoutine(choice)) {
    if (!source.access.may(choice.botId, "assign")) return { state: "denied", routine: null };
    const found = await routines.read(choice.botId, choice.routineId);
    if (!found) return { state: "changed", routine: null };
    const met = found.on === (choice.do === "resumeRoutine");
    return { state: met ? "done" : "open", routine: found.name };
  }
  const state = already(card, choice)
    ? "done"
    : card.transferTo || OVER.has(card.status) || changedSince(card, commentAt)
      ? "changed"
      : choice.do === "give" && !source.access.may(choice.botId, "assign")
        ? "denied"
        : choice.do === "give" && (card.status === "running" || card.maker)
          ? "busy"
          : choice.do === "later" && choice.until <= Date.now()
            ? "changed"
            : "open";
  return { state, routine: null };
}

/** The card's open parts the caller may see, which go with it when it is cancelled. */
const openParts = async (source: Reader, card: CardView): Promise<string[]> =>
  (await linksFor(source, card)).links
    .filter(
      ({ relation, status }) =>
        relation === "splitInto" && status !== "done" && status !== "archived",
    )
    .map(({ id }) => id);

const choicesOf = (row: Row): CardChoice[] => z.array(cardChoiceSchema).parse(row.choices);

/** The choices on a card with where each stands now; the card is one the caller may see. */
export async function choicesOn(
  source: Reader,
  cardId: string,
  routines: RoutineSwitch,
): Promise<ChoiceSet[]> {
  const card = await cardFor(source, cardId);
  const rows = await source.db
    .select({ row: cardChoice, by: user.name })
    .from(cardChoice)
    .leftJoin(user, eq(user.id, cardChoice.pressedBy))
    .where(eq(cardChoice.cardId, cardId))
    .orderBy(asc(cardChoice.createdAt));
  const parts = rows.some(({ row }) => row.choices.some((choice) => choice.do === "cancel"))
    ? (await openParts(source, card)).length
    : 0;
  return Promise.all(
    rows.map(async ({ row, by }) => ({
      id: row.id,
      botId: row.botId,
      commentAt: row.commentAt,
      options: await Promise.all(
        choicesOf(row).map(async (choice) => ({
          choice,
          ...(await stateOf(source, card, row, choice, routines)),
          parts: choice.do === "cancel" ? parts : 0,
        })),
      ),
      pressed:
        row.pressed === null || !row.pressedAt
          ? null
          : { index: row.pressed, by, at: row.pressedAt.getTime() },
    })),
  );
}

/**
 * Writes the Bot's comment and keeps the choices under it. The card's worker reads a comment as an
 * instruction, so the card runs with the rights of `asker` from then on, as after any comment.
 */
export async function offerChoices(
  source: Reader,
  botId: string,
  { id, text, choices }: { id: string; text: string; choices: CardChoice[] },
  routines: RoutineSwitch,
  asker: Asker,
): Promise<{ id: string }> {
  const card = await cardFor(source, id);
  for (const choice of choices) {
    if (choice.do === "give") source.access.require(choice.botId, "see");
    if (choice.do === "later" && choice.until <= Date.now())
      throw new ChoiceRefused("The moment of a later choice must still be to come.");
    if (isRoutine(choice)) {
      source.access.require(choice.botId, "assign");
      if (!(await routines.read(choice.botId, choice.routineId)))
        throw new ChoiceRefused("That Bot has no such routine.");
    } else if (already(card, choice))
      throw new ChoiceRefused(
        `The card is that way already, so ${choice.do} would change nothing.`,
      );
  }
  const commentAt = await withCompanyCard(source, id, async (home, native) => {
    const work = { kind: "card", cardId: id } as const;
    const behind = typeof asker === "string" ? await keepingMark(source.db, work, asker) : asker;
    await handTo(source, home, { id, cardId: native }, behind);
    const said = await onBoard(source, home, {
      op: "comment",
      id: native,
      body: text,
      author: botId,
    });
    if (said.op !== "comment") throw new BindingError("mismatch");
    boardValue(said.outcome);
    const { comments } = await refreshed(source, id, home, false);
    const own = comments.findLast((comment) => comment.author === botId && comment.text === text);
    if (!own) throw new CardRefused(id);
    return own.at;
  });
  const kept = `choice-${randomBytes(6).toString("hex")}`;
  await source.db.insert(cardChoice).values({ id: kept, cardId: id, botId, commentAt, choices });
  boardDesk(source).changed();
  return { id: kept };
}

const rowFor = async (source: Reader, id: string): Promise<Row> => {
  const [row] = await source.db.select().from(cardChoice).where(eq(cardChoice.id, id));
  if (!row) throw new CardGone(id);
  await cardFor(source, row.cardId);
  return row;
};

/** Does what the choice says, for the person who pressed it; a card that moved on is left alone. */
export async function pressChoice(
  source: Reader,
  { id, index }: { id: string; index: number },
  userId: string,
  asking: Asking,
  routines: RoutineSwitch,
): Promise<string> {
  const row = await rowFor(source, id);
  const choice = choicesOf(row)[index];
  if (!choice) throw new CardGone(id);
  // Taken before anything moves, so two presses at once do one thing.
  const [mine] = await source.db
    .update(cardChoice)
    .set({ pressed: index, pressedBy: userId, pressedAt: new Date(), undo: null })
    .where(and(eq(cardChoice.id, id), isNull(cardChoice.pressed)))
    .returning();
  if (!mine) throw new ChoiceStale(id);
  try {
    const card = await companyCard(source, row.cardId);
    const { state } = await stateOf(source, card, row, choice, routines);
    if (state !== "open") throw new ChoiceStale(id);
    if (isRoutine(choice)) {
      await routines.set(choice.botId, choice.routineId, choice.do === "resumeRoutine");
      return row.cardId;
    }
    const undo =
      choice.do === "later"
        ? await putOff(source, card, choice.until, asking)
        : await changed(source, card, choice, asking);
    await source.db.update(cardChoice).set({ undo }).where(eq(cardChoice.id, id));
    return row.cardId;
  } catch (error) {
    await release(source, id);
    throw error;
  }
}

const release = ({ db }: Reader, id: string) =>
  db
    .update(cardChoice)
    .set({ pressed: null, pressedBy: null, pressedAt: null, undo: null })
    .where(eq(cardChoice.id, id));

async function putOff(source: Reader, card: CardView, until: number, asking: Asking) {
  const { status, botId } = card;
  const after = await moveSeen(source, card.id, { to: "scheduled", until }, asking);
  return [{ id: card.id, mark: markOf(after), was: { status, botId, until: card.until } }];
}

const MOVES = { done: "done", start: "ready", cancel: "archived" } as const;

async function changed(
  source: Reader,
  card: CardView,
  choice: Extract<CardChoice, { do: "done" | "start" | "cancel" | "give" }>,
  asking: Asking,
) {
  const change =
    choice.do === "give"
      ? ({ kind: "give", botId: choice.botId } as const)
      : ({ kind: "move", to: MOVES[choice.do] } as const);
  const parts = choice.do === "cancel" ? await openParts(source, card) : [];
  // The parts go only once the card itself went; one that does not go stays on the board.
  const { cards } = await changeCards(source, { ids: [card.id], change }, asking);
  if (cards.length === 0) throw new CardRefused(card.id);
  const { cards: gone } = await changeCards(source, { ids: parts, change }, asking);
  return [...cards, ...gone];
}

type Back = z.infer<typeof undoCardsInputSchema>["cards"][number]["back"];

/** Where a card goes back to; only Hermes starts and blocks work, as `restoreTarget` in the clients. */
function backTo(status: CardStatus, until: number | null): Back {
  if (status === "running" || status === "review") return { kind: "move", to: "ready" };
  if (status === "blocked" || status === "scheduled")
    return { kind: "move", to: "scheduled", ...(until ? { until } : {}) };
  return { kind: "move", to: status };
}

/** Takes a press back, unless the card or the routine changed again since. */
export async function undoChoice(
  source: Reader,
  id: string,
  asking: Asking,
  routines: RoutineSwitch,
): Promise<string> {
  const row = await rowFor(source, id);
  const choice = row.pressed === null ? undefined : choicesOf(row)[row.pressed];
  if (!choice) throw new ChoiceStale(id);
  if (isRoutine(choice)) {
    source.access.require(choice.botId, "assign");
    const resumed = choice.do === "resumeRoutine";
    if ((await routines.read(choice.botId, choice.routineId))?.on !== resumed)
      throw new ChoiceStale(id);
    await routines.set(choice.botId, choice.routineId, !resumed);
  } else {
    const cards = choiceUndoSchema.parse(row.undo ?? []);
    if (cards.length === 0) throw new ChoiceStale(id);
    const { undone } = await undoCards(
      source,
      {
        cards: cards.map(({ id: card, mark, was }) => ({
          id: card,
          mark,
          back:
            choice.do === "give"
              ? { kind: "give", botId: was.botId }
              : backTo(was.status, was.until),
        })),
      },
      asking,
    );
    if (undone === 0) throw new ChoiceStale(id);
  }
  await release(source, id);
  return row.cardId;
}
