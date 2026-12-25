import { ORPCError } from "@orpc/server";

import type { Access } from "../access/access";
import { seesRaised, viewerOf } from "../access/filters";
import { cardFor } from "../company/card-sources";
import { cardDesk, CardNotFound, type CardDesk } from "../company/cards";
import type { CompanySource } from "../company/installations";
import { PutOffTimeRefused } from "../company/put-off";
import { personProcedure, protectedProcedure } from "../index";
import {
  botCardSchema,
  type BotCard,
  cardListSchema,
  cardRefInputSchema,
  postponeCardInputSchema,
  rateCardInputSchema,
} from "../schemas/cards";

// Cards Bots raise for the company's people (rung 3: Novogent's Hermes plugin's raise_card). Whoever
// works with a Bot sees and handles its cards, as with decisions, but one raised in a person's own
// conversation is theirs alone; each change names who made it.

/** A card that is gone or finished, or a postpone time out of range, as the procedure's error. */
function refusal(error: unknown): never {
  if (error instanceof CardNotFound) throw new ORPCError("NOT_FOUND", { message: "No such card." });
  if (error instanceof PutOffTimeRefused)
    throw new ORPCError("BAD_REQUEST", { message: "Postpone to a time within the next month." });
  throw error;
}

/** The card desk, once the caller may see the card; any other is no card. */
async function cardsOf(context: CompanySource & { access: Access }, id: string): Promise<CardDesk> {
  const desk = cardDesk(context);
  const about = await desk.aboutOf(id);
  if (!about || !seesRaised(context.access, about, await viewerOf(context.db, context.access)))
    refusal(new CardNotFound());
  return desk;
}

export const cardsRouter = {
  /** The cards showing now, the brief first, and how many wait for a later time. */
  list: protectedProcedure.output(cardListSchema).handler(async ({ context }) => {
    const viewer = await viewerOf(context.db, context.access);
    const list = await cardDesk(context).list(
      (card) => seesRaised(context.access, card, viewer),
      viewer,
    );
    const forReader = (cards: BotCard[]) =>
      Promise.all(cards.map((card) => cardFor(context, card)));
    return {
      ...list,
      cards: await forReader(list.cards),
      ...(list.putOff ? { putOff: await forReader(list.putOff) } : {}),
    };
  }),

  /**
   * Rates a card helpful or not, with a reason why not, or takes the rating back; the Bot reads it
   * from its next turn on.
   */
  rate: personProcedure
    .input(rateCardInputSchema)
    .output(botCardSchema)
    .handler(async ({ context, input }) => {
      const desk = await cardsOf(context, input.id);
      return cardFor(context, await desk.rate(input.id, input, context.person.id).catch(refusal));
    }),

  /** Hides a card from the person until `until`, when it shows to them and they are told again. */
  postpone: personProcedure
    .input(postponeCardInputSchema)
    .output(botCardSchema)
    .handler(async ({ context, input }) => {
      const desk = await cardsOf(context, input.id);
      return cardFor(
        context,
        await desk.postpone(input.id, input.until, context.person.id).catch(refusal),
      );
    }),

  /** Marks a card done; it leaves the Hub. */
  done: personProcedure
    .input(cardRefInputSchema)
    .output(botCardSchema)
    .handler(async ({ context, input }) => {
      const desk = await cardsOf(context, input.id);
      return cardFor(context, await desk.done(input.id, context.person.id).catch(refusal));
    }),

  /** Undoes a done, or the person's own postpone: the card shows to them again now. */
  restore: protectedProcedure
    .input(cardRefInputSchema)
    .output(botCardSchema)
    .handler(async ({ context, input }) => {
      const desk = await cardsOf(context, input.id);
      const viewer = await viewerOf(context.db, context.access);
      return cardFor(context, await desk.restore(input.id, viewer).catch(refusal));
    }),
};
