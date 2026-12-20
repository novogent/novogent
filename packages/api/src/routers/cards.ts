import { ORPCError } from "@orpc/server";

import { cardDesk, CardNotFound, CardTimeRefused } from "../company/cards";
import { personProcedure, protectedProcedure } from "../index";
import {
  botCardSchema,
  cardListSchema,
  cardRefInputSchema,
  postponeCardInputSchema,
  rateCardInputSchema,
} from "../schemas/cards";

// Cards Bots raise for the company's people (rung 3: Novogent's Hermes plugin's raise_card). Every
// signed-in person sees and handles every card, as with decisions; each change names who made it.

/** A card that is gone or finished, or a postpone time out of range, as the procedure's error. */
function refusal(error: unknown): never {
  if (error instanceof CardNotFound) throw new ORPCError("NOT_FOUND", { message: "No such card." });
  if (error instanceof CardTimeRefused)
    throw new ORPCError("BAD_REQUEST", { message: "Postpone to a time within the next month." });
  throw error;
}

export const cardsRouter = {
  /** The cards showing now, the brief first, and how many wait for a later time. */
  list: protectedProcedure
    .output(cardListSchema)
    .handler(({ context }) => cardDesk(context.db, context.hermes).list()),

  /** Rates a card helpful or not, or takes the rating back; the Bot reads it from its next turn on. */
  rate: personProcedure
    .input(rateCardInputSchema)
    .output(botCardSchema)
    .handler(({ context, input }) =>
      cardDesk(context.db, context.hermes)
        .rate(input.id, input.rating, context.person.id)
        .catch(refusal),
    ),

  /** Hides a card until `until`, when it shows and is announced again. */
  postpone: personProcedure
    .input(postponeCardInputSchema)
    .output(botCardSchema)
    .handler(({ context, input }) =>
      cardDesk(context.db, context.hermes)
        .postpone(input.id, input.until, context.person.id)
        .catch(refusal),
    ),

  /** Marks a card done; it leaves the Hub. */
  done: personProcedure
    .input(cardRefInputSchema)
    .output(botCardSchema)
    .handler(({ context, input }) =>
      cardDesk(context.db, context.hermes).done(input.id, context.person.id).catch(refusal),
    ),

  /** Undoes a done or a postpone: the card shows again now. */
  restore: protectedProcedure
    .input(cardRefInputSchema)
    .output(botCardSchema)
    .handler(({ context, input }) =>
      cardDesk(context.db, context.hermes).restore(input.id).catch(refusal),
    ),
};
