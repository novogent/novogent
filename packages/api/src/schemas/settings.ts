import { z } from "zod";

// How the company's server and its Hermes are doing, and what this installation runs.

export const pressureSchema = z.enum(["ok", "elevated", "critical", "unknown"]);
export type Pressure = z.infer<typeof pressureSchema>;

export const serverStatusSchema = z.object({
  hermesVersion: z.string(),
  /** Every part Hermes checks answers. */
  healthy: z.boolean(),
  /** Hermes's background process that runs messaging apps and Routines. */
  background: z.object({ running: z.boolean() }),
  storage: z.enum(["ok", "degraded", "unknown"]),
  /** Messaging apps connected to Hermes, when any are set up. */
  apps: z.object({ configured: z.number().int(), connected: z.number().int() }).nullable(),
  memory: z.object({
    pressure: pressureSchema,
    freeMb: z.number().nullable(),
    totalMb: z.number().nullable(),
  }),
  disk: z.object({
    pressure: pressureSchema,
    freeMb: z.number().nullable(),
    totalMb: z.number().nullable(),
  }),
  /** The folder that holds the company's Hermes data on the server; null when Hermes hides it. */
  dataFolder: z.string().nullable(),
});
export type ServerStatus = z.infer<typeof serverStatusSchema>;

const maintenanceRiskSchema = z
  .array(
    z.strictObject({
      machine: z.string().nullable(),
      bots: z.array(z.string()),
      unknown: z.boolean(),
    }),
  )
  .optional();
export type MaintenanceRisk = NonNullable<z.infer<typeof maintenanceRiskSchema>>;

/** The parts of Novogent a Hermes that dropped something Novogent calls can affect. */
const HERMES_PARTS = [
  "connection",
  "plugin",
  "chat",
  "bots",
  "groups",
  "models",
  "connections",
  "passwords",
  "abilities",
  "tasks",
  "routines",
  "memory",
  "files",
  "messaging",
  "computer",
  "voice",
  "apps",
  "settings",
] as const;

export const hermesUpdateSchema = z.object({
  risk: maintenanceRiskSchema,
  /** The installed Hermes version, as Hermes names it. */
  current: z.string().nullable(),
  available: z.boolean(),
  /** How many changes behind, when Hermes can count them. */
  behind: z.number().int().nullable(),
  /** The version the update installs, when Hermes names it. */
  target: z.string().nullable(),
  /** This Novogent was tested with `target`; false also when Hermes names none. */
  tested: z.boolean(),
  /**
   * What a check of the installed Hermes found when it is newer than any this Novogent was tested
   * with, else null: the parts of Novogent that miss a call (technical names in `calls`), or
   * `checked` false when Hermes gave nothing to check against.
   */
  untested: z
    .object({
      checked: z.boolean(),
      affected: z.array(z.object({ part: z.enum(HERMES_PARTS), calls: z.array(z.string()) })),
    })
    .nullable(),
  /**
   * Who updates this Hermes: this server (`here`), what runs Hermes (`elsewhere`: a container image
   * or a package manager, in Hermes's words below), or nobody from here (`notInstalled`: a server
   * that runs from no installation, as in development).
   */
  way: z.enum(["here", "elsewhere", "notInstalled"]),
  /** Hermes's own words on who updates it, when it is `elsewhere` (technical, English). */
  hermesSays: z.string().nullable(),
  /** An update runs now; the page follows it. */
  updating: z.boolean(),
});
export type HermesUpdateInfo = z.infer<typeof hermesUpdateSchema>;

/** Where a running Hermes update stands. */
export const hermesUpdatePhaseSchema = z.enum([
  "starting",
  /** Hermes waits for running work to finish before it changes anything. */
  "waiting",
  "cancelling",
  "updating",
  /** Hermes is updated; Novogent fits its own connection to it, as a repair does. */
  "fitting",
]);
export type HermesUpdatePhase = z.infer<typeof hermesUpdatePhaseSchema>;

/**
 * What a Hermes update shows as it goes: each `progress` replaces the one before (its lines are the
 * run's latest), then how it ended. `restarts`: Novogent restarts to use the new Hermes, and the
 * page waits for it.
 */
export const hermesUpdateEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("progress"),
    phase: hermesUpdatePhaseSchema,
    /** The run's latest lines, Hermes's own (technical, English). */
    lines: z.array(z.string()),
    /** The Bots whose work the update waits for. */
    working: z.array(z.string()),
    /** Seconds Hermes still waits before it goes ahead on its own, when it says. */
    waitLeftS: z.number().int().nullable(),
    canCancel: z.boolean(),
    canStopWork: z.boolean(),
  }),
  z.object({
    type: z.literal("done"),
    version: z.string().nullable(),
    /** Something Hermes left for a person, in its words, when the update went in with one. */
    note: z.string().nullable(),
    restarts: z.boolean(),
  }),
  z.object({
    type: z.literal("failed"),
    /** `untested`: the newest Hermes is one this Novogent was not tested with, and nobody accepted that. */
    problem: z.enum(["refused", "failed", "lost", "notInstalled", "untested"]),
    /** Hermes's own words on why (technical, English). */
    message: z.string().nullable(),
  }),
  z.object({ type: z.literal("cancelled") }),
]);
export type HermesUpdateEvent = z.infer<typeof hermesUpdateEventSchema>;

/** Whether the server reaches the company's Hermes, for the owner who can repair it. */
export const hermesReachSchema = z.object({
  risk: maintenanceRiskSchema,
  reachable: z.boolean(),
  /** Hermes's own words on why not (technical, English), or null when it gave none. */
  reason: z.string().nullable(),
  /** The server runs from an installation it can repair; a container's has none. */
  repairable: z.boolean(),
  /** A repair runs now. */
  repairing: z.boolean(),
});
export type HermesReach = z.infer<typeof hermesReachSchema>;

/**
 * What a repair of the server's connection to Hermes shows, as it goes: its messages in the
 * person's words, a program's own output (`output`) and notes, then how it ended. `restarts`: the
 * server restarts to take the repaired settings, so the page waits for it.
 */
export const hermesRepairEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("line"),
    tone: z.enum(["step", "info", "ok", "warn", "fail", "output"]),
    text: z.string(),
  }),
  z.object({ type: z.literal("note"), title: z.string().nullable(), body: z.string() }),
  z.object({ type: z.literal("done"), reachable: z.boolean(), restarts: z.boolean() }),
  z.object({ type: z.literal("failed"), problem: z.enum(["notInstalled", "failed"]) }),
]);
export type HermesRepairEvent = z.infer<typeof hermesRepairEventSchema>;

export const aboutSchema = z.object({
  novogentVersion: z.string(),
});
export type About = z.infer<typeof aboutSchema>;

/** A Novogent release version, `major.minor.patch`. */
export const novogentVersionSchema = z.string().regex(/^\d{1,4}\.\d{1,4}\.\d{1,6}$/);

/** The running Novogent version and the newest one whose notes the signed-in person has read. */
export const whatsNewSchema = z.object({
  current: novogentVersionSchema,
  seen: novogentVersionSchema.nullable(),
});
export type WhatsNew = z.infer<typeof whatsNewSchema>;

export const markWhatsNewInputSchema = z.object({ version: novogentVersionSchema });
