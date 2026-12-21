import { BindingError } from "../company/bindings";
import { companyBot, profileName } from "../company/identity";
import { HermesApiError, NoSuchBot, learning, memory, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { personProcedure, protectedProcedure } from "../index";
import { memoryServiceProcedures } from "./memory-service";
import { botIdSchema } from "../schemas/bots";
import {
  learningSchema,
  learningSettingsSchema,
  memoryEntryIdSchema,
  memoryOverviewSchema,
  memoryTextSchema,
  pendingWriteIdSchema,
  pendingWriteKindSchema,
  type MemoryKind,
  type MemoryOverview,
} from "../schemas/memory";

// Memory is per Bot: Hermes keeps it in the Bot's profile, and every write here touches that
// profile's memory files only, so every signed-in person may change it, as with the Bot's chat.

const botInput = z.object({ botId: botIdSchema });

const KIND: Record<memory.MemoryFile, MemoryKind> = { memory: "work", profile: "people" };

/** Characters the way Hermes counts them: code points, entries joined with its delimiter. */
const length = (text: string) => Array.from(text).length;

function toOverview(read: Awaited<ReturnType<typeof memory.readMemory>>): MemoryOverview {
  const room = (file: memory.MemoryFile) => {
    const texts = read.entries.filter((entry) => entry.file === file).map((entry) => entry.text);
    return {
      used: texts.length ? length(texts.join(memory.MEMORY_ENTRY_DELIMITER)) : 0,
      limit: read.settings.limit[file],
      on: read.settings.on[file],
    };
  };
  return {
    entries: read.entries.map((entry) => ({
      id: entry.id,
      kind: KIND[entry.file],
      text: entry.text,
    })),
    room: { work: room("memory"), people: room("profile") },
    service: read.settings.provider,
  };
}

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

  /** Everything the Bot remembers, with each kind's room. */
  list: protectedProcedure
    .input(botInput)
    .output(memoryOverviewSchema)
    .handler(({ context, input }) =>
      fromHermes(
        context,
        async (hub) => toOverview(await memory.readMemory(hub.api, profileName(hub, input.botId))),
        input.botId,
      ),
    ),

  /** Replaces one entry's text; the Bot answers from the new text from its next turn. */
  edit: protectedProcedure
    .input(botInput.extend({ id: memoryEntryIdSchema, text: memoryTextSchema }))
    .output(z.object({ saved: z.literal(true) }))
    .errors(changeErrors)
    .handler(({ context, input, errors }) =>
      fromHermes(
        context,
        async (hub) => {
          await memory
            .editMemoryEntry(hub, profileName(hub, input.botId), input.id, input.text)
            .catch((error) => {
              if (error instanceof memory.MemoryFullError) throw errors.MEMORY_FULL();
              if (error instanceof memory.MemoryEntryChangedError) throw errors.MEMORY_CHANGED();
              throw error;
            });
          return { saved: true as const };
        },
        input.botId,
      ),
    ),

  /** Forgets one entry. The client holds it back while its undo is offered. */
  forget: protectedProcedure
    .input(botInput.extend({ id: memoryEntryIdSchema }))
    .output(z.object({ forgotten: z.literal(true) }))
    .errors({ MEMORY_CHANGED: changeErrors.MEMORY_CHANGED })
    .handler(({ context, input, errors }) =>
      fromHermes(
        context,
        async (hub) => {
          await memory
            .forgetMemoryEntry(hub, profileName(hub, input.botId), input.id)
            .catch((error) => {
              if (error instanceof memory.MemoryEntryChangedError) throw errors.MEMORY_CHANGED();
              throw error;
            });
          return { forgotten: true as const };
        },
        input.botId,
      ),
    ),

  /** Forgets everything the Bot remembers; Hermes keeps no copy, so this cannot be undone. */
  forgetAll: personProcedure
    .input(botInput)
    .output(z.object({ forgotten: z.literal(true) }))
    .handler(({ context, input }) =>
      fromHermes(
        context,
        async (hub) => {
          await memory.forgetAllMemory(hub, profileName(hub, input.botId));
          return { forgotten: true as const };
        },
        input.botId,
      ),
    ),

  /** How the Bot learns on its own, and the memory and skill writes waiting for an answer. */
  learning: protectedProcedure
    .input(botInput)
    .output(learningSchema)
    .handler(({ context, input }) =>
      fromHermes(
        context,
        async (hub) => {
          const [settings, pending] = await Promise.all([
            learning.learningSettings(hub.api, profileName(hub, input.botId)),
            learning.pendingWrites(hub.install, profileName(hub, input.botId)),
          ]);
          return { settings, pending };
        },
        input.botId,
      ),
    ),

  /** Turns the background review or an approval gate on or off; the rest stays as it is. */
  setLearning: protectedProcedure
    .input(botInput.extend({ change: learningSettingsSchema.partial() }))
    .output(learningSettingsSchema)
    .handler(({ context, input }) =>
      fromHermes(
        context,
        async (hub) => {
          await learning.setLearningSettings(hub.api, profileName(hub, input.botId), input.change);
          return learning.learningSettings(hub.api, profileName(hub, input.botId));
        },
        input.botId,
      ),
    ),

  /** Saves or skips a waiting write; Hermes refuses one whose target changed since it waited. */
  answerWrite: protectedProcedure
    .input(
      botInput.extend({
        kind: pendingWriteKindSchema,
        id: pendingWriteIdSchema,
        apply: z.boolean(),
      }),
    )
    .output(z.object({ answered: z.literal(true) }))
    .errors({ WRITE_REFUSED: { status: 409 }, BOT_BUSY: { status: 409 } })
    .handler(({ context, input, errors }) =>
      fromHermes(
        context,
        async (hub) => {
          await learning
            .answerPendingWrite(
              hub.install,
              companyBot(hub, input.botId),
              input.kind,
              input.id,
              input.apply,
            )
            .catch((error) => {
              if (error instanceof learning.PendingWriteRefused) throw errors.WRITE_REFUSED();
              if (error instanceof learning.PendingWriteBusy) throw errors.BOT_BUSY();
              throw error;
            });
          return { answered: true as const };
        },
        input.botId,
      ),
    ),
};
