import type { Access } from "../access/access";
import { bindingOf, companyBot } from "../company/identity";
import { BindingError } from "../company/bindings";
import type { CompanySource } from "../company/installations";
import { inspectSnapshot, type SnapshotAction } from "../files/snapshots";
import { randomUUID } from "node:crypto";

import { user } from "@novogent/db/schema/auth";
import { fileRestore } from "@novogent/db/schema/restores";
import { ORPCError } from "@orpc/server";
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

async function snapshot(
  context: CompanySource,
  botId: string,
  action: SnapshotAction,
  signal?: AbortSignal,
) {
  const remote = await context.installations?.remoteBinding(botId);
  if (remote) {
    const result = await remote.home.snapshot(remote.bot, action, signal);
    await remote.verify();
    return { result, hub: null };
  }
  const hub = await context.hermes(botId);
  const scope = bindingOf(hub, botId).bindingId;
  const result = await inspectSnapshot(companyBot(hub, botId), scope, action, signal);
  return { result, hub };
}

const requireOwner = (access: Access) => {
  if (!access.owner)
    throw new ORPCError("FORBIDDEN", { message: "Only an owner looks into the working folder." });
};

const chatOf = (botId: string, topic: string | null | undefined) =>
  and(
    eq(fileRestore.botId, botId),
    topic ? eq(fileRestore.topic, topic) : isNull(fileRestore.topic),
  );

/**
 * File snapshots of a Bot's chat (the Bot Chat or a topic): the ones Hermes keeps, how the working
 * folder differs from one now, and putting files back from one. Hermes keeps no record of a
 * restore, so each is Novogent's own, shown in the chat to everyone who opens it.
 *
 * A snapshot holds the whole working folder, with every Bot's and everybody's files, so only an
 * owner, who browses that folder, sees or changes files through one.
 */
export const checkpointsRouter = {
  list: protectedProcedure
    .input(pinChatSchema)
    .output(checkpointListSchema)
    .handler(async ({ context, input, signal }) => {
      if (!context.access.owner) return { enabled: false, checkpoints: [] };
      const { result } = await snapshot(
        context,
        input.botId,
        { op: "list", topic: input.topic ?? null },
        signal,
      );
      if (result.op !== "list") throw new BindingError("mismatch");
      return result.value;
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
    .handler(async ({ context, input, signal }) => {
      requireOwner(context.access);
      const { result } = await snapshot(
        context,
        input.botId,
        { op: "diff", topic: input.topic ?? null, checkpoint: input.checkpoint },
        signal,
      );
      if (result.op !== "diff") throw new BindingError("mismatch");
      return result.value;
    }),

  /**
   * Puts one file, or every file the Bot changed, back as the snapshot holds it, without asking:
   * the chat records who did it, and Hermes's own snapshot taken first keeps what was there.
   */
  restore: personProcedure
    .input(restoreInputSchema)
    .output(restoreResultSchema)
    .handler(async ({ context, input, signal }) => {
      requireOwner(context.access);
      const { botId, checkpoint, version } = input;
      const topic = input.topic ?? null;
      const file = input.file ?? null;
      const { result, hub } = await snapshot(
        context,
        botId,
        { op: "restore", topic, checkpoint, version, ...(file ? { file } : {}) },
        signal,
      );
      if (result.op !== "restore") throw new BindingError("mismatch");
      if (!result.value.ok) return result.value;
      if (result.at === null) throw new BindingError("mismatch");
      await context.db.insert(fileRestore).values({
        id: randomUUID(),
        botId: input.botId,
        topic,
        checkpoint: input.checkpoint,
        checkpointAt: new Date(result.at),
        file,
        restoredBy: context.person.id,
      });
      // The record, and a history Hermes may have rewound, reach every app following the chat.
      if (hub) botLive(hub, input.botId, topic).refreshed();
      return result.value;
    }),
};
