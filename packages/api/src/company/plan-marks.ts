import { planPart, workPlan } from "@novogent/db/schema/work-plans";
import { eq } from "drizzle-orm";

import type { BoardCard } from "../schemas/board";
import type { CompanySource } from "./installations";

const OVER: ReadonlySet<string> = new Set(["done", "archived"]);

/** Each card's place in the plan it is a part of, counted from the cards the board shows. */
export async function planMarks(
  { db }: Pick<CompanySource, "db">,
  cards: readonly BoardCard[],
): Promise<Map<string, NonNullable<BoardCard["plan"]>>> {
  const marks = new Map<string, NonNullable<BoardCard["plan"]>>();
  const rows = await db
    .select({ part: planPart, title: workPlan.title })
    .from(planPart)
    .innerJoin(workPlan, eq(workPlan.id, planPart.planId));
  if (rows.length === 0) return marks;
  const byId = new Map(cards.map((card) => [card.id, card]));
  for (const [id, parts] of Map.groupBy(rows, ({ part }) => part.planId)) {
    // A finished card leaves the board after a while, so one that is missing is over.
    const done = parts.filter(({ part }) => OVER.has(byId.get(part.cardId)?.status ?? "done"));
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
