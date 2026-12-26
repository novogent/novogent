import { z } from "zod";

import { pinChatSchema } from "./pins.ts";

/** A snapshot, by the git hash Hermes names it with. */
export const checkpointIdSchema = z.string().regex(/^[0-9a-f]{7,64}$/);

/** A file inside the chat's working folder, as the snapshot's difference names it. */
export const checkpointFileSchema = z
  .string()
  .min(1)
  .max(1024)
  .refine((path) => !path.includes("\0") && !path.startsWith("/"), "A path inside the folder");

/** A snapshot Hermes took of a chat's working folder before a Bot's reply changed it. */
export const checkpointSchema = z.object({
  id: checkpointIdSchema,
  /** When Hermes took it (ms, to the second). */
  at: z.number(),
  /** Hermes took it before restoring another snapshot rather than before a Bot's change. */
  beforeRestore: z.boolean(),
});
export type Checkpoint = z.infer<typeof checkpointSchema>;

/** A person put files back from a snapshot in this chat. */
export const fileRestoreSchema = z.object({
  id: z.string(),
  checkpoint: checkpointIdSchema,
  /** When the snapshot was taken (ms). */
  checkpointAt: z.number(),
  /** The one file put back; null for every file the Bot changed. */
  file: z.string().nullable(),
  /** Who did it; null once that account is gone. */
  by: z.string().nullable(),
  at: z.number(),
});
export type FileRestore = z.infer<typeof fileRestoreSchema>;

/** A chat's snapshots, newest first. */
export const checkpointListSchema = z.object({
  /** The chat's session takes snapshots. */
  enabled: z.boolean(),
  checkpoints: z.array(checkpointSchema),
});
export type CheckpointList = z.infer<typeof checkpointListSchema>;

export const checkpointInputSchema = pinChatSchema.extend({ checkpoint: checkpointIdSchema });

const diffLineSchema = z.object({
  kind: z.enum(["add", "remove", "same", "hunk"]),
  text: z.string(),
});
export type DiffLine = z.infer<typeof diffLineSchema>;

/** How the working folder differs now from a snapshot, file by file. */
const reviewedVersion = z.string().regex(/^[0-9a-f]{64}$/);
export const checkpointDiffSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    files: z.array(
      z.object({
        path: z.string(),
        /** The snapshot does not hold it, so only restoring every file removes it. */
        created: z.boolean(),
        added: z.number(),
        removed: z.number(),
        lines: z.array(diffLineSchema),
      }),
    ),
    /** Hermes cut the difference short: the last file may show only part of its lines. */
    cut: z.boolean(),
    version: reviewedVersion.nullable(),
  }),
  /** Hermes no longer keeps the snapshot. */
  z.object({ ok: z.literal(false), reason: z.literal("gone") }),
]);
export type CheckpointDiff = z.infer<typeof checkpointDiffSchema>;

export const restoreInputSchema = checkpointInputSchema.extend({
  version: reviewedVersion,
  /** One file to put back; absent for every file the Bot changed. */
  file: checkpointFileSchema.optional(),
});

/**
 * What a restore did. Refused: the snapshot is no longer kept (`gone`), the Bot is answering
 * (`busy`, for every file only), another app holds the chat (`held`), or Hermes said why in its
 * own words (`refused`, with `detail`).
 */
export const restoreResultSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    /** Files somebody edited by hand since the Bot wrote them, which stay as they are. */
    kept: z.array(z.string()),
    /** The newest message and its reply left the chat, so the Bot works from the files restored. */
    rewound: z.boolean(),
  }),
  z.object({
    ok: z.literal(false),
    reason: z.enum(["gone", "busy", "held", "refused", "stale", "unsafe"]),
    detail: z.string().nullable(),
  }),
]);
export type RestoreResult = z.infer<typeof restoreResultSchema>;
