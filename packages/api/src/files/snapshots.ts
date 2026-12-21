import { checkpoints, type BotConnection } from "@novogent/hermes";
import { z } from "zod";

import {
  checkpointDiffSchema,
  checkpointIdSchema,
  checkpointListSchema,
  restoreInputSchema,
  restoreResultSchema,
} from "../schemas/checkpoints";
import { topicIdSchema } from "../schemas/topics";

const chat = z.strictObject({ topic: topicIdSchema.nullable() });
export const snapshotAction = z.discriminatedUnion("op", [
  chat.extend({ op: z.literal("list") }),
  chat.extend({ op: z.literal("diff"), checkpoint: checkpointIdSchema }),
  chat.extend({
    op: z.literal("restore"),
    ...restoreInputSchema.pick({ checkpoint: true, file: true, version: true }).shape,
  }),
]);
export type SnapshotAction = z.infer<typeof snapshotAction>;

export const snapshotResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("list"), value: checkpointListSchema }),
  z.strictObject({ op: z.literal("diff"), value: checkpointDiffSchema }),
  z.strictObject({ op: z.literal("restore"), at: z.int().nullable(), value: restoreResultSchema }),
]);

export async function inspectSnapshot(
  bot: BotConnection,
  scope: string,
  action: SnapshotAction,
  signal?: AbortSignal,
): Promise<z.infer<typeof snapshotResult>> {
  const { op, topic } = action;
  const listed = await checkpoints.listCheckpoints(bot, topic);
  signal?.throwIfAborted();
  if (op === "list") return { op, value: listed };
  // Hermes reports an empty diff for a snapshot it no longer keeps.
  const kept = listed.checkpoints.find((row) => row.id === action.checkpoint);
  if (op === "diff") {
    if (!kept) return { op, value: { ok: false, reason: "gone" } };
    return {
      op,
      value: { ok: true, ...(await checkpoints.checkpointDiff(bot, kept.id, topic, scope)) },
    };
  }
  if (!kept) return { op, at: null, value: { ok: false, reason: "gone", detail: null } };
  try {
    const restored = await checkpoints.restoreCheckpoint(bot, kept.id, action.file ?? null, topic, {
      scope,
      version: action.version,
      ...(signal ? { signal } : {}),
    });
    return { op, at: kept.at, value: { ok: true, ...restored } };
  } catch (error) {
    if (!(error instanceof checkpoints.RestoreRefused)) throw error;
    return {
      op,
      at: null,
      value: { ok: false, reason: error.reason, detail: error.message || null },
    };
  }
}
