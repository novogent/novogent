import type { z } from "zod";

import type { Asker } from "../access/authority";
import type { CallerActor } from "../index";
import type { CardView } from "../schemas/board";
import type {
  ChangedCard,
  ChangedCards,
  changeCardsInputSchema,
  undoCardsInputSchema,
} from "../schemas/many-cards";
import { CardRefused } from "./board";
import { bringBack } from "./card-returns";
import { atWorkOn } from "./checks";
import { assignCard, cardFor, moveCard, type Reader } from "./company-board";

// One change over several cards (ADR-024): each goes through what changes a single card, so access,
// the rights it runs with and its history stay the same. A card that refuses holds up no other.

/** Who asks: for the history, and whose rights a card started by it runs with. */
export interface Asking {
  actor: CallerActor;
  name: string;
  asker: Asker;
  /** The Bots behind the call; none for a person's own. */
  bots?: readonly string[];
}

type Move = Omit<Parameters<typeof moveCard>[1], "id">;

/** Moves a card the caller may see. An archived one that was finished comes back finished. */
export async function moveSeen(
  source: Reader,
  id: string,
  move: Move,
  { name, asker, bots = [] }: Asking,
): Promise<CardView> {
  const card = await cardFor(source, id);
  if (card.status === "archived" && move.to === "done" && card.completedAt !== null)
    return (await bringBack(source, id, name)).card;
  // Checked work ends by its check, so the Bot at work on it cannot finish it here instead.
  if (move.to === "done" && card.check && atWorkOn(card, bots)) throw new CardRefused(id);
  return moveCard(source, { id, ...move }, name, asker);
}

/** What tells a card's state from a later one; Hermes repeats a hold on every pass, so holds do not count. */
export const markOf = (card: CardView): string =>
  [
    card.status,
    card.transferTo ?? card.botId ?? "",
    card.commentCount,
    card.history.filter(({ kind }) => kind !== "held").length,
  ].join("|");

/** Finished work goes back by "Send back", which says why; a check keeps its two Bots. */
function refuses(card: CardView, change: z.infer<typeof changeCardsInputSchema>["change"]) {
  if (card.transferTo) return true;
  const over = card.status === "done" || card.status === "archived";
  return change.kind === "give"
    ? over || card.maker !== undefined
    : over && change.to !== "archived";
}

export async function changeCards(
  source: Reader,
  { ids, change }: z.infer<typeof changeCardsInputSchema>,
  asking: Asking,
): Promise<ChangedCards> {
  const cards: ChangedCard[] = [];
  let skipped = 0;
  for (const id of ids)
    try {
      const before = await cardFor(source, id);
      const { status, botId, until } = before;
      if (change.kind === "give" ? botId === change.botId : status === change.to) continue;
      if (refuses(before, change)) throw new CardRefused(id);
      const after =
        change.kind === "give"
          ? await assignCard(source, { id, botId: change.botId }, asking.asker, asking.bots)
          : await moveSeen(source, id, { to: change.to }, asking);
      cards.push({ id, mark: markOf(after), was: { status, botId, until } });
    } catch {
      skipped += 1;
    }
  return { cards, skipped };
}

/** Takes such a change back, except on cards that moved on since. */
export async function undoCards(
  source: Reader,
  { cards }: z.infer<typeof undoCardsInputSchema>,
  asking: Asking,
): Promise<{ undone: number; left: number }> {
  let undone = 0;
  for (const { id, mark, back } of cards)
    try {
      if (markOf(await cardFor(source, id)) !== mark) continue;
      if (back.kind === "give") {
        if (back.botId) source.access.require(back.botId, "assign");
        await assignCard(source, { id, botId: back.botId }, asking.asker, asking.bots);
      } else {
        const { to, until } = back;
        const later = to === "scheduled" && until !== undefined && until > Date.now();
        await moveSeen(source, id, { to, ...(later ? { until } : {}) }, asking);
      }
      undone += 1;
    } catch {
      // Counted as left: the person reads how many stayed.
    }
  return { undone, left: cards.length - undone };
}
