import { HermesApiError, NoSuchBot, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { onOwnDevice } from "../access/own-device";
import { runMemoryAction } from "../company/ability-dispatch";
import { BindingError } from "../company/bindings";
import { superadminProcedure } from "../index";
import { memoryServiceProcedures } from "./memory-service";
import { memoryShareProcedures } from "./memory-shares";
import { botIdSchema } from "../schemas/bots";
import {
  learningSchema,
  learningSettingsSchema,
  memoryEntryIdSchema,
  memoryOverviewSchema,
  memoryTextSchema,
  pendingWriteIdSchema,
  pendingWriteKindSchema,
} from "../schemas/memory";

// Memory is per Bot: Hermes keeps it in the Bot's profile, and every write here touches that
// profile's memory files only, so every signed-in person may change it, as with the Bot's chat.

const botInput = z.object({ botId: botIdSchema });
const learningChange = botInput.extend({ change: learningSettingsSchema.partial() });

const turnsGateOff = (input: unknown): boolean => {
  const { askMemory, askSkills } = learningChange.safeParse(input).data?.change ?? {};
  return askMemory === false || askSkills === false;
};

/**
 * Runs a Hermes call and turns its failure into an error a client can act on: a Bot or an item
 * Hermes does not know is `NOT_FOUND`, another refusal `BAD_GATEWAY`, a Hermes that cannot be
 * reached `SERVICE_UNAVAILABLE`. Hermes's own messages never reach a client.
 */
export async function fromHermes<T>(
  context: { hermes: (botId?: string) => Promise<HermesHub> },
  run: (hub: HermesHub) => Promise<T>,
  botId?: string,
): Promise<T> {
  try {
    return await run(await context.hermes(botId));
  } catch (error) {
    if (
      error instanceof BindingError ||
      error instanceof NoSuchBot ||
      error instanceof ORPCError ||
      error instanceof z.ZodError
    )
      throw error;
    if (error instanceof HermesApiError) {
      throw new ORPCError(error.status === 404 ? "NOT_FOUND" : "BAD_GATEWAY", { cause: error });
    }
    throw new ORPCError("SERVICE_UNAVAILABLE", { cause: error });
  }
}

const changeErrors = {
  MEMORY_CHANGED: { status: 409 },
  MEMORY_FULL: { status: 422 },
} as const;

export const memoryRouter = {
  ...memoryServiceProcedures,
  ...memoryShareProcedures,

  /** Everything the Bot remembers, with each kind's room. */
  list: superadminProcedure
    .input(botInput)
    .output(memoryOverviewSchema)
    .handler(async ({ context, input, signal }) => {
      const reply = await runMemoryAction(context, input.botId, { op: "list" }, signal);
      if (reply.op !== "list") throw new BindingError("mismatch");
      return reply.overview;
    }),

  /** Replaces one entry's text; the Bot answers from the new text from its next turn. */
  edit: superadminProcedure
    .input(botInput.extend({ id: memoryEntryIdSchema, text: memoryTextSchema }))
    .output(z.object({ saved: z.literal(true) }))
    .errors(changeErrors)
    .handler(async ({ context, input, errors, signal }) => {
      const { botId, id, text } = input;
      const reply = await runMemoryAction(context, botId, { op: "edit", id, text }, signal);
      if (reply.op !== "edit") throw new BindingError("mismatch");
      if (reply.outcome === "MEMORY_FULL") throw errors.MEMORY_FULL();
      if (reply.outcome === "MEMORY_CHANGED") throw errors.MEMORY_CHANGED();
      return { saved: true as const };
    }),

  /** Forgets one entry. The client holds it back while its undo is offered. */
  forget: superadminProcedure
    .input(botInput.extend({ id: memoryEntryIdSchema }))
    .output(z.object({ forgotten: z.literal(true) }))
    .errors({ MEMORY_CHANGED: changeErrors.MEMORY_CHANGED })
    .handler(async ({ context, input, errors, signal }) => {
      const reply = await runMemoryAction(
        context,
        input.botId,
        { op: "forget", id: input.id },
        signal,
      );
      if (reply.op !== "forget") throw new BindingError("mismatch");
      if (reply.outcome === "MEMORY_CHANGED") throw errors.MEMORY_CHANGED();
      return { forgotten: true as const };
    }),

  /** Forgets everything the Bot remembers; Hermes keeps no copy, so this cannot be undone. */
  forgetAll: superadminProcedure
    .input(botInput)
    .output(z.object({ forgotten: z.literal(true) }))
    .handler(async ({ context, input, signal }) => {
      const reply = await runMemoryAction(context, input.botId, { op: "forgetAll" }, signal);
      if (reply.op !== "forgetAll") throw new BindingError("mismatch");
      return { forgotten: reply.forgotten };
    }),

  /** How the Bot learns on its own, and the memory and skill writes waiting for an answer. */
  learning: superadminProcedure
    .input(botInput)
    .output(learningSchema)
    .handler(async ({ context, input, signal }) => {
      const reply = await runMemoryAction(context, input.botId, { op: "learning" }, signal);
      if (reply.op !== "learning") throw new BindingError("mismatch");
      return reply.review;
    }),

  /**
   * Turns the background review or an approval gate on or off; the rest stays as it is. A gate
   * holds what a Bot would teach itself for a person to read, so a Bot turns one on and never off.
   */
  setLearning: superadminProcedure
    .use(onOwnDevice("/bots/$botId/memory", { when: turnsGateOff }))
    .input(learningChange)
    .output(learningSettingsSchema)
    .handler(async ({ context, input, signal }) => {
      const reply = await runMemoryAction(
        context,
        input.botId,
        { op: "setLearning", change: input.change },
        signal,
      );
      if (reply.op !== "setLearning") throw new BindingError("mismatch");
      return reply.settings;
    }),

  /**
   * Saves or skips a waiting write; Hermes refuses one whose target changed since it waited. The
   * write waits for a person to read it, so no Bot answers.
   */
  answerWrite: superadminProcedure
    .use(onOwnDevice("/bots/$botId/memory"))
    .input(
      botInput.extend({
        kind: pendingWriteKindSchema,
        id: pendingWriteIdSchema,
        apply: z.boolean(),
      }),
    )
    .output(z.object({ answered: z.literal(true) }))
    .errors({ WRITE_REFUSED: { status: 409 }, BOT_BUSY: { status: 409 } })
    .handler(async ({ context, input, signal, errors }) => {
      const { botId, kind, id, apply } = input;
      const reply = await runMemoryAction(
        context,
        botId,
        { op: "answerWrite", kind, id, apply },
        signal,
      );
      if (reply.op !== "answerWrite") throw new BindingError("mismatch");
      if (reply.outcome === "WRITE_REFUSED") throw errors.WRITE_REFUSED();
      if (reply.outcome === "BOT_BUSY") throw errors.BOT_BUSY();
      return { answered: true as const };
    }),
};
