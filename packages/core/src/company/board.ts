import type { AppRouterClient } from "@novogent/api/routers/index";
import type { Board, BoardCard, CARD_MOVES, CardStatus } from "@novogent/api/schemas/board";

import { startOfToday } from "../reader-clock.ts";
import { useCompanyTicks } from "./ticks.ts";

export type CardMove = (typeof CARD_MOVES)[number];

/** Calls `onChange` whenever a card on the board changes, so a client reads the board again. */
export function useBoardTicks({
  client,
  onChange,
}: {
  client: AppRouterClient;
  onChange: () => void;
}): void {
  useCompanyTicks({ client, topic: "board", onChange });
}

/**
 * The board after a person's move, before Hermes answers: the card leaves its column and heads the
 * one it moved to, or leaves the board when it is archived. Hermes's answer replaces it.
 */
export function moveOnBoard(board: Board, id: string, to: CardMove): Board {
  const card = board.columns.flatMap((column) => column.cards).find((each) => each.id === id);
  if (!card) return board;
  return {
    ...board,
    columns: board.columns.map((column) => {
      const rest = column.cards.filter((each) => each.id !== id);
      return column.status === to
        ? { status: column.status, cards: [{ ...card, status: to }, ...rest] }
        : { status: column.status, cards: rest };
    }),
  };
}

/** How many cards the board holds. */
export const boardSize = (board: Board): number =>
  board.columns.reduce((sum, column) => sum + column.cards.length, 0);

const PERSON_MOVES: readonly CardMove[] = ["triage", "ready", "scheduled", "blocked", "done"];

/**
 * The columns a person may move a card to from where it stands, by Hermes's rules: it blocks only a
 * card that is ready or running, and promotes a card in "to do" as soon as nothing it waits on is
 * open, so "to do" is never a person's move and "later" is where a person parks one. Hermes still
 * refuses a move its own state forbids (a parent not done, for one); archiving is its own action.
 */
export function cardMoves(status: CardStatus): CardMove[] {
  const allowed: Record<CardMove, boolean> = {
    triage: status !== "triage",
    todo: false,
    ready: status !== "ready" && status !== "running",
    scheduled: status !== "scheduled",
    blocked: status === "ready" || status === "running",
    done: status !== "done",
    archived: false,
  };
  return PERSON_MOVES.filter((move) => allowed[move]);
}

/**
 * Where undoing an archive puts a card back: where it stood, except that only Hermes's dispatcher
 * starts work, so a card it was running or checking goes back up next, and a blocked card is
 * parked for later, since Hermes blocks only a card that is ready or running.
 */
export function restoreTarget(previous: CardStatus): CardMove {
  if (previous === "running" || previous === "review") return "ready";
  if (previous === "blocked" || previous === "scheduled") return "scheduled";
  if (previous === "archived") return "todo";
  return previous;
}

// The order a Bot's open tasks show in: what it does now, what waits on a person, then the rest.
const TASK_ORDER: readonly CardStatus[] = [
  "running",
  "blocked",
  "review",
  "ready",
  "todo",
  "scheduled",
  "triage",
];

/** The tasks not done yet, the ones worked on first, newest first within a column. */
function openTasks(board: Board): BoardCard[] {
  const rank = (card: BoardCard) => TASK_ORDER.indexOf(card.status);
  return board.columns
    .flatMap((column) => column.cards)
    .filter((card) => rank(card) !== -1)
    .sort(
      (a, b) =>
        rank(a) - rank(b) || (b.startedAt ?? b.createdAt ?? 0) - (a.startedAt ?? a.createdAt ?? 0),
    );
}

/** The tasks on one Bot that are not done yet, the one it works on first, newest first within a column. */
export function botTasks(board: Board, botId: string): BoardCard[] {
  return openTasks(board).filter((card) => card.botId === botId);
}

/** Today's work across the company: the tasks done since midnight out of those and the open ones. */
export interface TodaysWork {
  done: number;
  total: number;
  /** The open tasks, the ones worked on first. */
  open: BoardCard[];
}

/** Today's work on the board at `now` (the reader's midnight starts the day); null with nothing on it. */
export function todaysWork(board: Board, now: number): TodaysWork | null {
  const midnight = startOfToday(now);
  const open = openTasks(board);
  const done = board.columns
    .flatMap((column) => column.cards)
    .filter((card) => card.status === "done" && (card.completedAt ?? 0) >= midnight).length;
  const total = done + open.length;
  return total === 0 ? null : { done, total, open };
}
