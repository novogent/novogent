import { setTimeout } from "node:timers/promises";

import { NoSuchTopic } from "@novogent/hermes";
import { z } from "zod";

import { markFailedSteps } from "../company/actions";
import { attachBackups } from "../company/backup-replies";
import { attachMissingParts } from "../company/missing-parts";
import { BindingError } from "../company/bindings";
import { runChat } from "../company/chat-dispatch";
import { chatInput } from "../company/chat-input";
import { attachEscalations } from "../company/decisions";
import { historyFields } from "../company/history-actions";
import { attributeHistory } from "../company/identity";
import { prepareSlides } from "../documents/slides";
import { chatPlace, FileSeal } from "../files/refs";
import { keepHandedOver, withVersions } from "../files/versions";
import { protectedProcedure } from "../index";
import { helperStepsSchema, historyPageSchema } from "../schemas/chat";
import { askedPageSchema, chatFindsSchema, type ChatFinds } from "../schemas/chat-finds";
import { personId } from "../schemas/person";

/** The longest an opening chat waits for a hand-over to be copied. */
const COPY_WAIT_MS = 1_500;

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
      const place = { botId, topic: topic ?? null };
      if (!input.cursor) {
        prepareSlides(context, botId, items);
        // The server copies a hand-over as its reply ends; this catches up what it was not up for.
        // A slow copy goes on behind the answer, which then counts it the next time.
        const kept = keepHandedOver(context, place, items).catch(() => undefined);
        await Promise.race([kept, setTimeout(COPY_WAIT_MS, undefined, { ref: false })]);
      }
      const seal = await FileSeal.of(context, botId, chatPlace(topic));
      return {
        items: seal.history(
          await attachEscalations(
            context.db,
            botId,
            await attachMissingParts(
              context.db,
              botId,
              await attachBackups(
                context.db,
                botId,
                await markFailedSteps(
                  context.db,
                  botId,
                  await withVersions(context.db, place, items),
                ),
              ),
            ),
          ),
          context.access.owner,
        ),
        cursor: reply.result.cursor,
      };
    }),

  /**
   * The person's own messages in the chat, newest first, or everyone's in a topic several people
   * read: what they asked and the headings of the replies, so an old question is found again without
   * the chat being loaded. `cursor` reads on from an answer, `until` starts at an earlier moment.
   */
  asked: protectedProcedure
    .input(chatInput.extend({ ...historyFields.asked, everyone: z.boolean().default(false) }))
    .output(askedPageSchema)
    .handler(async ({ context, input, signal }) => {
      const { botId, topic, everyone, cursor, until } = input;
      const { person } = context;
      const asker = person && !everyone ? { id: personId(person.id), name: person.name } : null;
      const reply = await runChat(
        context,
        botId,
        {
          kind: "history",
          action: {
            op: "asked",
            topic: topic ?? null,
            asker,
            ...(cursor ? { cursor } : {}),
            ...(until ? { until } : {}),
          },
        },
        signal,
      );
      if (reply.kind !== "history" || reply.result.op !== "asked")
        throw new BindingError("mismatch");
      if (reply.result.outcome === "NO_SUCH_TOPIC") throw new NoSuchTopic();
      return reply.result.outcome;
    }),

  /** The files, links and web pages of the chat, newest first, each with the message it stands in. */
  finds: protectedProcedure
    .input(chatInput.extend(historyFields.finds))
    .output(chatFindsSchema)
    .handler(async ({ context, input, signal }) => {
      const { botId, topic, cursor } = input;
      const reply = await runChat(
        context,
        botId,
        {
          kind: "history",
          action: { op: "finds", topic: topic ?? null, ...(cursor ? { cursor } : {}) },
        },
        signal,
      );
      if (reply.kind !== "history" || reply.result.op !== "finds")
        throw new BindingError("mismatch");
      const { outcome } = reply.result;
      if (outcome === "NO_SUCH_TOPIC") throw new NoSuchTopic();
      const seal = await FileSeal.of(context, botId, chatPlace(topic));
      const made: ChatFinds["made"] = outcome.gone.map((gone) => ({ ...gone, file: null }));
      const sent: ChatFinds["sent"] = [];
      for (const item of seal.history(outcome.files, context.access.owner)) {
        if (item.kind !== "message" || item.rowId === null) continue;
        const { rowId, at } = item;
        for (const file of item.files ?? []) made.push({ rowId, at, name: file.name, file });
        for (const file of item.attachments ?? []) sent.push({ rowId, at, file });
      }
      made.sort((a, b) => b.rowId - a.rowId);
      return { made, sent, links: outcome.links, pages: outcome.pages, cursor: outcome.cursor };
    }),

  /**
   * What a helper the Bot sent off in this chat did, step by step, while it works and after. Null when
   * Hermes no longer keeps it, or it belongs to another chat.
   */
  helperSteps: protectedProcedure
    .input(chatInput.extend(historyFields.helperSteps))
    .output(helperStepsSchema.nullable())
    .handler(async ({ context, input, signal }) => {
      const { botId, topic, helper } = input;
      const reply = await runChat(
        context,
        botId,
        { kind: "history", action: { op: "helperSteps", topic: topic ?? null, helper } },
        signal,
      );
      if (reply.kind !== "history" || reply.result.op !== "helperSteps")
        throw new BindingError("mismatch");
      const { outcome } = reply.result;
      if (outcome === "NO_SUCH_TOPIC") throw new NoSuchTopic();
      if (!outcome) return null;
      const steps = await markFailedSteps(context.db, botId, outcome.steps);
      return { ...outcome, steps: steps.filter((item) => item.kind === "step") };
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
