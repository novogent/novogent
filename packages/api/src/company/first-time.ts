import { cardVerdict } from "@novogent/db/schema/checks";
import { and, eq, isNull } from "drizzle-orm";

import { seesCard } from "../access/filters";
import type { FirstTime } from "../schemas/board";
import { dayKey, dayStart } from "../schemas/time-zone";
import { companyZone } from "./clock";
import { companyBoard, companyCard, type Reader } from "./company-board";

// How often a Bot's work was accepted the first time (ADR-024), from the judgments kept with its
// cards. Work nobody judged says nothing about it, so it is counted apart.

/**
 * A card counts in the month of its first judgment, so one that comes back later still counts once.
 * A return that was taken back is no judgment.
 */
export async function firstTime(
  source: Reader,
  botId: string,
  now = Date.now(),
): Promise<FirstTime> {
  const zone = await companyZone(source.db);
  const since = dayStart(`${dayKey(now, zone).slice(0, 7)}-01`, zone);
  const verdicts = await source.db
    .select({ cardId: cardVerdict.cardId, passed: cardVerdict.passed, at: cardVerdict.at })
    .from(cardVerdict)
    .where(and(eq(cardVerdict.makerBotId, botId), isNull(cardVerdict.undoneAt)));
  const judged = new Map<string, { first: number; returned: boolean }>();
  for (const { cardId, passed, at } of verdicts) {
    const before = judged.get(cardId);
    judged.set(cardId, {
      first: Math.min(before?.first ?? Infinity, at.getTime()),
      returned: before?.returned || !passed,
    });
  }
  const measured = [...judged].filter(([, { first }]) => first >= since);
  const back = measured.filter(([, { returned }]) => returned).toSorted(byNewest);

  const { columns } = await companyBoard(source);
  const cards = new Map(columns.flatMap((column) => column.cards).map((card) => [card.id, card]));
  // The board leaves out archived cards, which are read one by one.
  const returned = await Promise.all(
    back.map(async ([id]) => cards.get(id) ?? (await companyCard(source, id).catch(() => null))),
  );
  return {
    accepted: measured.length - back.length,
    measured: measured.length,
    unchecked: [...cards.values()].filter(
      (card) =>
        card.status === "done" &&
        (card.maker ?? card.botId) === botId &&
        (card.completedAt ?? 0) >= since &&
        !judged.has(card.id),
    ).length,
    returned: returned.flatMap((card) =>
      card && seesCard(source.access, card)
        ? [{ id: card.id, title: card.title, status: card.status }]
        : [],
    ),
  };
}

type Judged = [string, { first: number }];
const byNewest = ([, a]: Judged, [, b]: Judged) => b.first - a.first;
