import { boardRoute } from "@novogent/db/schema/goals";
import { planPart, workPlan } from "@novogent/db/schema/work-plans";
import { and, eq, inArray, isNotNull } from "drizzle-orm";

import type { BoardCard } from "../schemas/board";
import type { CompanySource } from "./installations";

const OVER: ReadonlySet<string> = new Set(["done", "archived"]);

/** Whether a stopped plan holds the card, which Hermes knows by `cardId` on that computer. */
export async function heldByPlan(
  db: Pick<CompanySource["db"], "select">,
  at: { installationId: string; cardId: string },
): Promise<boolean> {
  const [held] = await db
    .select({ id: planPart.cardId })
    .from(planPart)
    .innerJoin(boardRoute, eq(boardRoute.id, planPart.cardId))
    .where(
      and(
        eq(boardRoute.installationId, at.installationId),
        eq(boardRoute.cardId, at.cardId),
        isNotNull(planPart.held),
      ),
    );
  return held !== undefined;
}

/**
 * Each card's place in the plan it is a part of, counted from the cards the board shows; `offline`
 * names the computers whose cards are not among them.
 */
export async function planMarks(
  { db }: Pick<CompanySource, "db">,
  cards: readonly BoardCard[],
  offline: readonly string[],
): Promise<Map<string, NonNullable<BoardCard["plan"]>>> {
  const marks = new Map<string, NonNullable<BoardCard["plan"]>>();
  const rows = await db
    .select({ part: planPart, title: workPlan.title })
    .from(planPart)
    .innerJoin(workPlan, eq(workPlan.id, planPart.planId));
  if (rows.length === 0) return marks;
  const byId = new Map(cards.map((card) => [card.id, card]));
  const away = new Set(
    offline.length === 0
      ? []
      : (
          await db
            .select({ id: boardRoute.id })
            .from(boardRoute)
            .where(inArray(boardRoute.installationId, [...offline]))
        ).map(({ id }) => id),
  );
  for (const [id, parts] of Map.groupBy(rows, ({ part }) => part.planId)) {
    // A finished card leaves the board after a while, so one missing from a board that answered is over.
    const done = parts.filter(({ part: { cardId } }) =>
      OVER.has(byId.get(cardId)?.status ?? (away.has(cardId) ? "" : "done")),
    );
    for (const { part, title } of parts)
      if (byId.has(part.cardId))
        marks.set(part.cardId, {
          id,
          title,
          number: part.number,
          done: done.length,
          total: parts.length,
        });
  }
  return marks;
}
