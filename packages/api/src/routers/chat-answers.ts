import { readSharedOne } from "@novogent/auth/shared-conversations";
import { z } from "zod";

import { askIdSchema } from "../company/answer-actions";
import { AnswerNotUndoable, listAnswers, respondToAsk, undoAnswer } from "../company/answers";
import { NotKeptApart, requireApart } from "../company/apart";
import { budgetDesk } from "../company/budget";
import { chatInput } from "../company/chat-input";
import { signedInProcedure } from "../index";
import { answerViewSchema, askAnswerSchema } from "../schemas/chat";

export const chatAnswersRouter = {
  /**
   * Answer the Bot's open ask. The audit keeps no value and skips dismissals. `FORBIDDEN` for a
   * lasting approval, a key or a login from anyone but an owner, and in a shared topic for an ask
   * of another person's turn.
   */
  respond: signedInProcedure
    .input(chatInput.extend({ askId: askIdSchema, answer: askAnswerSchema }))
    .output(z.object({ answered: z.boolean(), answer: z.string().nullable() }))
    .handler(({ context, input, signal }) => respondToAsk(context, context.access, input, signal)),

  /** The answers this person gave since `since` (ms), newest first. */
  answers: signedInProcedure
    .input(z.object({ since: z.number().int().nonnegative() }))
    .output(z.object({ answers: z.array(answerViewSchema) }))
    .handler(async ({ context, input }) => ({
      answers: (await listAnswers(context.db, context.session.user.id, input.since)).filter(
        ({ botId }) => context.access.may(botId, "message"),
      ),
    })),

  /**
   * Tell the original Bot that the person took an answer back, or revoke a lasting approval, which
   * any owner may.
   */
  unanswer: signedInProcedure
    .input(z.object({ id: z.string().min(1).max(64) }))
    .output(answerViewSchema)
    .errors({ NOT_UNDOABLE: { status: 409 } })
    .handler(async ({ context, input, signal, errors }) => {
      try {
        const { access, session } = context;
        const { id, name } = session.user;
        const person = { id, name, owner: access.owner };
        return await undoAnswer(context, person, input.id, signal, async (answer) => {
          const { botId, topic, undo } = answer;
          // Making a Bot stricter needs no right to talk with it from an owner.
          if (undo !== "tell" && access.owner) return;
          access.require(botId, "message");
          if (undo !== "tell") return;
          if (topic !== null && (await readSharedOne(context.db, topic)))
            access.require(botId, "share");
          // Telling the Bot starts a turn, which a pause, a spent budget and its own rules hold.
          if (!(await budgetDesk(context).canStart(botId))) throw new AnswerNotUndoable(input.id);
          await requireApart(context, botId, { asker: id });
        });
      } catch (error) {
        if (error instanceof AnswerNotUndoable || error instanceof NotKeptApart)
          throw errors.NOT_UNDOABLE();
        throw error;
      }
    }),
};
