import { z } from "zod";

import { askIdSchema } from "../company/answer-actions";
import { AnswerNotUndoable, listAnswers, respondToAsk, undoAnswer } from "../company/answers";
import { chatInput } from "../company/chat-input";
import { signedInProcedure } from "../index";
import { answerViewSchema, askAnswerSchema } from "../schemas/chat";

export const chatAnswersRouter = {
  /** Answer the Bot's open ask. The audit keeps no value and skips dismissals. */
  respond: signedInProcedure
    .input(chatInput.extend({ askId: askIdSchema, answer: askAnswerSchema }))
    .output(z.object({ answered: z.boolean(), answer: z.string().nullable() }))
    .handler(({ context, input, signal }) =>
      respondToAsk(context, context.session.user.id, input, signal),
    ),

  /** The answers this person gave since `since` (ms), newest first. */
  answers: signedInProcedure
    .input(z.object({ since: z.number().int().nonnegative() }))
    .output(z.object({ answers: z.array(answerViewSchema) }))
    .handler(async ({ context, input }) => ({
      answers: (await listAnswers(context.db, context.session.user.id, input.since)).filter(
        ({ botId }) => context.access.may(botId, "message"),
      ),
    })),

  /** Tell the original Bot that the person took an answer back or revoke a lasting approval. */
  unanswer: signedInProcedure
    .input(z.object({ id: z.string().min(1).max(64) }))
    .output(answerViewSchema)
    .errors({ NOT_UNDOABLE: { status: 409 } })
    .handler(async ({ context, input, signal, errors }) => {
      try {
        const { access, session } = context;
        return await undoAnswer(context, session.user, input.id, signal, (botId) =>
          access.require(botId, "message"),
        );
      } catch (error) {
        if (error instanceof AnswerNotUndoable) throw errors.NOT_UNDOABLE();
        throw error;
      }
    }),
};
