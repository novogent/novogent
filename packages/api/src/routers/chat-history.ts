import { NoSuchTopic } from "@novogent/hermes";
import { z } from "zod";

import { markFailedSteps } from "../company/actions";
import { attachBackups } from "../company/backup-replies";
import { BindingError } from "../company/bindings";
import { runChat } from "../company/chat-dispatch";
import { chatInput } from "../company/chat-input";
import { attachEscalations } from "../company/decisions";
import { historyFields } from "../company/history-actions";
import { attributeHistory } from "../company/identity";
import { chatPlace, FileSeal } from "../files/refs";
import { protectedProcedure } from "../index";
import { historyPageSchema } from "../schemas/chat";

export const chatHistoryRouter = {
  /** A page of the chat's stored history, oldest first; `cursor` reads the page before it. */
  history: protectedProcedure
    .input(chatInput.extend(historyFields.history))
    .output(historyPageSchema)
    .handler(async ({ context, input, signal }) => {
      const { botId, topic, ...fields } = input;
      const reply = await runChat(
        context,
        botId,
        { kind: "history", action: { op: "history", topic: topic ?? null, ...fields } },
        signal,
      );
      if (reply.kind !== "history" || reply.result.op !== "history")
        throw new BindingError("mismatch");
      if (reply.result.error === "NO_SUCH_TOPIC") throw new NoSuchTopic();
      const items = await attributeHistory(
        context.db,
        reply.installationId,
        reply.result.items,
        botId,
      );
      const seal = await FileSeal.of(context, botId, chatPlace(topic));
      return {
        items: seal.history(
          await attachEscalations(
            context.db,
            botId,
            await attachBackups(context.db, botId, await markFailedSteps(context.db, botId, items)),
          ),
          context.access.owner,
        ),
        cursor: reply.result.cursor,
      };
    }),

  /** The chat as Hermes renders it for saving, with recognized secrets hidden when requested. */
  export: protectedProcedure
    .input(chatInput.extend(historyFields.export))
    .output(z.object({ content: z.string() }))
    .errors({ TOO_LARGE: { status: 413 }, EMPTY: { status: 404 } })
    .handler(async ({ context, input, errors, signal }) => {
      const { botId, topic, ...fields } = input;
      const reply = await runChat(
        context,
        botId,
        { kind: "history", action: { op: "export", topic: topic ?? null, ...fields } },
        signal,
      );
      if (reply.kind !== "history" || reply.result.op !== "export")
        throw new BindingError("mismatch");
      const { outcome } = reply.result;
      if (outcome === "NO_SUCH_TOPIC") throw new NoSuchTopic();
      if (outcome === "TOO_LARGE") throw errors.TOO_LARGE();
      if (outcome === "EMPTY") throw errors.EMPTY();
      return outcome;
    }),
};
