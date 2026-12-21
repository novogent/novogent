import { ORPCError } from "@orpc/server";

import type { Access } from "../access/access";
import { worksWith } from "../access/filters";
import { cardDesk, CardNotFound, CardTimeRefused, type CardDesk } from "../company/cards";
import type { CompanySource } from "../company/installations";
import { personProcedure, protectedProcedure } from "../index";
import {
  botCardSchema,
  cardListSchema,
  cardRefInputSchema,
  postponeCardInputSchema,
  rateCardInputSchema,
} from "../schemas/cards";

// Cards Bots raise for the company's people (rung 3: Novogent's Hermes plugin's raise_card). Whoever
// works with a Bot sees and handles its cards, as with decisions; each change names who made it.

/** A card that is gone or finished, or a postpone time out of range, as the procedure's error. */
function refusal(error: unknown): never {
  if (error instanceof CardNotFound) throw new ORPCError("NOT_FOUND", { message: "No such card." });
  if (error instanceof CardTimeRefused)
    throw new ORPCError("BAD_REQUEST", { message: "Postpone to a time within the next month." });
  throw error;
}

/** The card desk, once the card is one of a Bot the caller works with; any other is no card. */
async function cardsOf(context: CompanySource & { access: Access }, id: string): Promise<CardDesk> {
  const desk = cardDesk(context);
  const botId = await desk.botOf(id);
  if (!botId || !worksWith(context.access, botId)) refusal(new CardNotFound());
  return desk;
}

export const cardsRouter = {
  /** The cards showing now, the brief first, and how many wait for a later time. */
  list: protectedProcedure
    .output(cardListSchema)
    .handler(({ context }) => cardDesk(context).list((id) => worksWith(context.access, id))),

  /** Rates a card helpful or not, or takes the rating back; the Bot reads it from its next turn on. */
  rate: personProcedure
    .input(rateCardInputSchema)
    .output(botCardSchema)
    .handler(async ({ context, input }) =>
      (await cardsOf(context, input.id))
        .rate(input.id, input.rating, context.person.id)
        .catch(refusal),
    ),

  /** Hides a card until `until`, when it shows and is announced again. */
  postpone: personProcedure
    .input(postponeCardInputSchema)
    .output(botCardSchema)
    .handler(async ({ context, input }) =>
      (await cardsOf(context, input.id))
        .postpone(input.id, input.until, context.person.id)
        .catch(refusal),
    ),

  /** Marks a card done; it leaves the Hub. */
  done: personProcedure
    .input(cardRefInputSchema)
    .output(botCardSchema)
    .handler(async ({ context, input }) =>
      (await cardsOf(context, input.id)).done(input.id, context.person.id).catch(refusal),
    ),

  /** Undoes a done or a postpone: the card shows again now. */
  restore: protectedProcedure
    .input(cardRefInputSchema)
    .output(botCardSchema)
    .handler(async ({ context, input }) =>
      (await cardsOf(context, input.id)).restore(input.id).catch(refusal),
    ),
};
