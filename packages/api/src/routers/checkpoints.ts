import { companyBot } from "../company/identity";
import { randomUUID } from "node:crypto";

import { user } from "@novogent/db/schema/auth";
import { fileRestore } from "@novogent/db/schema/restores";
import { checkpoints, type HermesHub } from "@novogent/hermes";
import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { personProcedure, protectedProcedure } from "../index";
import { botLive } from "../live/bot-live";
import {
  checkpointDiffSchema,
  checkpointInputSchema,
  checkpointListSchema,
  fileRestoreSchema,
  restoreInputSchema,
  restoreResultSchema,
} from "../schemas/checkpoints";
import { pinChatSchema } from "../schemas/pins";

/** The snapshot of the chat's working folder Hermes keeps under this id, if it still keeps it. */
async function keptCheckpoint(hub: HermesHub, botId: string, topic: string | null, id: string) {
  const listed = await checkpoints.listCheckpoints(companyBot(hub, botId), topic);
  return listed.checkpoints.find((each) => each.id === id) ?? null;
}

const chatOf = (botId: string, topic: string | null | undefined) =>
  and(
    eq(fileRestore.botId, botId),
    topic ? eq(fileRestore.topic, topic) : isNull(fileRestore.topic),
  );

/**
 * File snapshots of a Bot's chat (the Bot Chat or a topic): the ones Hermes keeps, how the working
 * folder differs from one now, and putting files back from one. Hermes keeps no record of a
 * restore, so each is Novogent's own, shown in the chat to everyone who opens it.
 */
export const checkpointsRouter = {
  list: protectedProcedure
    .input(pinChatSchema)
    .output(checkpointListSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      return checkpoints.listCheckpoints(companyBot(hub, input.botId), input.topic ?? null);
    }),

  /** The restores made in the chat, oldest first, with who made each. */
  restores: protectedProcedure
    .input(pinChatSchema)
    .output(z.array(fileRestoreSchema))
    .handler(async ({ context, input }) => {
      const rows = await context.db
        .select({ restore: fileRestore, name: user.name })
        .from(fileRestore)
        .leftJoin(user, eq(user.id, fileRestore.restoredBy))
        .where(chatOf(input.botId, input.topic))
        .orderBy(asc(fileRestore.at));
      return rows.map(({ restore, name }) => ({
        id: restore.id,
        checkpoint: restore.checkpoint,
        checkpointAt: restore.checkpointAt.getTime(),
        file: restore.file,
        by: name ?? null,
        at: restore.at.getTime(),
      }));
    }),

  /** How the working folder differs from the snapshot now: what putting it back would undo. */
  diff: protectedProcedure
    .input(checkpointInputSchema)
    .output(checkpointDiffSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const topic = input.topic ?? null;
      // Hermes answers an id it no longer keeps with an empty difference, not with an error.
      if (!(await keptCheckpoint(hub, input.botId, topic, input.checkpoint)))
        return { ok: false as const, reason: "gone" as const };
      const diff = await checkpoints.checkpointDiff(
        companyBot(hub, input.botId),
        input.checkpoint,
        topic,
      );
      return { ok: true as const, ...diff };
    }),

  /**
   * Puts one file, or every file the Bot changed, back as the snapshot holds it, without asking:
   * the chat records who did it, and Hermes's own snapshot taken first keeps what was there.
   */
  restore: personProcedure
    .input(restoreInputSchema)
    .output(restoreResultSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const topic = input.topic ?? null;
      const kept = await keptCheckpoint(hub, input.botId, topic, input.checkpoint);
      if (!kept) return { ok: false as const, reason: "gone" as const, detail: null };
      const file = input.file ?? null;
      const restored = await checkpoints
        .restoreCheckpoint(companyBot(hub, input.botId), input.checkpoint, file, topic)
        .catch((error: unknown) => {
          if (error instanceof checkpoints.RestoreRefused)
            return { reason: error.reason, detail: error.message || null };
          throw error;
        });
      if ("reason" in restored) return { ok: false as const, ...restored };
      await context.db.insert(fileRestore).values({
        id: randomUUID(),
        botId: input.botId,
        topic,
        checkpoint: input.checkpoint,
        checkpointAt: new Date(kept.at),
        file,
        restoredBy: context.person.id,
      });
      // The record, and a history Hermes may have rewound, reach every app following the chat.
      botLive(hub, input.botId, topic).refreshed();
      return { ok: true as const, kept: restored.kept, rewound: restored.rewound };
    }),
};
