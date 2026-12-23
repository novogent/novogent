import { z } from "zod";

// Novogent's own updates (Settings, Server): what runs, what waits, when it installs and how the
// last one went. The installer's release module owns the facts; every client reads them here.

export const updateHoldSchema = z.enum([
  /** Not a security update: it installs when an owner says so. */
  "ordinary",
  /** This server is updated another way; `way` says which. */
  "way",
  /** It needs a newer Hermes, whose update cannot be taken back. */
  "hermes",
  /** Another installation on the computer shares this Hermes. */
  "shared",
  /** An owner turned automatic installation off. */
  "off",
  /** A person went back to the version before it. */
  "takenBack",
  /** It failed several times. */
  "failed",
]);

export const updateWaySchema = z.enum([
  "here",
  "container",
  "development",
  "app",
  "noService",
  /** One of several workspaces of an installation, whose first one looks after updates. */
  "workspace",
]);

export const novogentUpdatesSchema = z.object({
  /** False while this version carries no release key: it asks nothing and installs nothing. */
  setUp: z.boolean(),
  way: updateWaySchema,
  version: z.string(),
  /** Security updates install themselves. */
  automatic: z.boolean(),
  checkedAt: z.number().nullable(),
  /** Why the last check gave nothing. */
  problem: z.enum(["unreachable", "refused", "tooNew", "older"]).nullable(),
  /** No genuine answer for two weeks, or no newer signature for months: new releases may be missed. */
  quiet: z.enum(["unreached", "old"]).nullable(),
  waiting: z
    .object({
      version: z.string(),
      urgency: z.enum(["urgent", "security", "ordinary"]),
      notes: z.object({ en: z.string(), tr: z.string() }),
      minHermes: z.string(),
      hold: updateHoldSchema.nullable(),
      /** From when it installs once the Bots are between turns, and by when at the latest. */
      from: z.number().nullable(),
      latest: z.number().nullable(),
      postponed: z.boolean(),
      /** Until when one more postponement puts it off; null when it cannot be. */
      postponeTo: z.number().nullable(),
      canInstall: z.boolean(),
    })
    .nullable(),
  /** The update running now, and the version it goes to. */
  running: z
    .object({
      version: z.string(),
      stage: z.enum(["starting", "downloading", "checking", "installing"]),
    })
    .nullable(),
  /** How the last update to a release ended; `problem` is null for one that runs now. */
  last: z
    .object({
      version: z.string(),
      at: z.number(),
      problem: z
        .enum(["busy", "download", "refused", "hermes", "update", "interrupted"])
        .nullable(),
    })
    .nullable(),
});
export type NovogentUpdates = z.infer<typeof novogentUpdatesSchema>;

/** The change log's subject of what happened to Novogent's own version. */
export const NOVOGENT_UPDATE = "novogentUpdate";

/** What the change log keeps of Novogent's own updates. */
export const updateChangeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("automatic"), on: z.boolean() }),
  z.object({ kind: z.literal("postponed"), version: z.string(), until: z.number() }),
  z.object({ kind: z.literal("asked"), version: z.string() }),
  z.object({ kind: z.literal("installed"), version: z.string(), from: z.string() }),
  z.object({ kind: z.literal("failed"), version: z.string(), from: z.string() }),
]);
export type UpdateChange = z.infer<typeof updateChangeSchema>;
