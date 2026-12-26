import { answerSecret, readSecretRequest } from "../bot-calls";
import { signedInProcedure } from "../index";
import {
  requestCallInputSchema,
  secretOutcomeSchema,
  secretRequestSchema,
  secretSubmitInputSchema,
} from "../schemas/secret-requests";
import { requestChat } from "./request-chat";

/**
 * The secrets a Bot asks a person for with its `request_secret` tool. Only a person's own device
 * calls these: the value goes from what they type into the action the request names, run with
 * their rights, and neither the Bot nor a reply ever carries it.
 */
export const secretsRouter = {
  /** The request a chat's card stands for: what it asks, and whether it still waits. */
  request: signedInProcedure
    .input(requestCallInputSchema)
    .output(secretRequestSchema)
    .handler(async ({ context, input }) => {
      const person = context.session.user;
      const chat = await requestChat(context, input, person);
      return readSecretRequest(chat, input.callId, person);
    }),

  /** Runs the requested action with the values the person typed, and tells the Bot how it went. */
  submit: signedInProcedure
    .input(secretSubmitInputSchema)
    .output(secretOutcomeSchema)
    .handler(async ({ context, input }) => {
      const chat = await requestChat(context, input, context.session.user);
      return answerSecret(context, chat, input);
    }),
};
