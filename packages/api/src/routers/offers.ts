import { signedInProcedure } from "../index";
import { requestCallInputSchema } from "../schemas/secret-requests";
import {
  answerOfferInputSchema,
  offerOutcomeSchema,
  settingsOfferSchema,
} from "../schemas/settings-offers";
import { answerOffer, readOffer } from "../settings-offers";
import { requestChat } from "./request-chat";

/**
 * The settings a Bot offers with its `offer_settings` tool. Only a person's own device calls these:
 * the choices are saved with their rights, and the Bot hears what they chose.
 */
export const offersRouter = {
  /** The offer a chat's card stands for: what the Bot suggests, what stands now, and its answer. */
  request: signedInProcedure
    .input(requestCallInputSchema)
    .output(settingsOfferSchema)
    .handler(async ({ context, input }) => {
      const chat = await requestChat(context, input, context.session.user);
      return readOffer(context, chat, input);
    }),

  /** Applies the person's choices, or declines the offer, and tells the Bot. */
  answer: signedInProcedure
    .input(answerOfferInputSchema)
    .output(offerOutcomeSchema)
    .handler(async ({ context, input }) => {
      const chat = await requestChat(context, input, context.session.user);
      return answerOffer(context, chat, input);
    }),
};
