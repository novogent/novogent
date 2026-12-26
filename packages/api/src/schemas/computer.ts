import { z } from "zod";

import { secret } from "./secret.ts";

/**
 * A Bot's computer: the desktop on the Hermes host its browser and computer use act on, which a
 * person watches live and takes over for a step only they can do. Hermes's own names (lease,
 * viewer id, profile key) stay on the server.
 */

/**
 * A browser page's own random key for its live view of one Bot's computer. The page sends it with
 * the live view and with every take over and give back, so the server knows which view holds it.
 */
export const viewerKeySchema = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/);

/**
 * Who has the computer: the Bot, the person in this page (`you`), the same person in another page
 * or device (`you-elsewhere`), or someone else (another account, or a Hermes app).
 */
export const computerControlSchema = z.enum(["bot", "you", "you-elsewhere", "someone"]);
export type ComputerControl = z.infer<typeof computerControlSchema>;

/**
 * Setting the computer up on the server, which installs the desktop's programs for the whole
 * machine: running (with the installer's latest line), waiting for the server's password, done or
 * failed. After a failure `command` is what to run on the server by hand, and `needsRoot` says the
 * server has no sudo there (a container), so it runs as root.
 */
export const computerSetupSchema = z.object({
  phase: z.enum(["running", "password", "done", "failed"]),
  line: z.string().nullable(),
  command: z.string().nullable(),
  needsRoot: z.boolean(),
});
export type ComputerSetup = z.infer<typeof computerSetupSchema>;

/**
 * A Bot's request for a person to take its computer over for one step, such as a sign-in only
 * they can do: the step and its detail in the Bot's words, when it asked, and the name of the
 * person who took the computer over for it. Handing the computer back tells the Bot to carry on.
 */
export const computerAskSchema = z.object({
  id: z.string(),
  step: z.string(),
  detail: z.string().nullable(),
  at: z.number(),
  takenBy: z.string().nullable(),
});
export type ComputerAsk = z.infer<typeof computerAskSchema>;

export const computerStatusSchema = z.discriminatedUnion("availability", [
  /** This Hermes has no computers for its Bots. */
  z.object({ availability: z.literal("unavailable") }),
  z.object({
    availability: z.literal("available"),
    /** The server can have one at all (Linux). */
    supported: z.boolean(),
    /** Its programs are on the server. */
    installed: z.boolean(),
    running: z.boolean(),
    control: computerControlSchema,
    /** When it last changed hands, in milliseconds since the epoch. */
    since: z.number().nullable(),
    /** What the person took it for, or what the Bot asked for. */
    reason: z.string(),
    /** The Bot's request for a person to take it over for one step, while it waits. */
    ask: computerAskSchema.nullable(),
    /** Starting it now would be refused: the server is short of free memory (Hermes's words). */
    blocker: z.string().nullable(),
    size: z.object({ width: z.number().int().positive(), height: z.number().int().positive() }),
    /** The programs still missing, by their package names (details only). */
    missing: z.array(z.string()),
    /** Where the desktop runs: `gateway` or `terminal:<backend>` (details only). */
    placement: z.string(),
    memoryAvailableMb: z.number().nullable(),
    /** The caller may set the computer up (it installs programs for the whole server). */
    canSetUp: z.boolean(),
    /** A setup on the server, while one runs and for a while after it ends. */
    setup: computerSetupSchema.nullable(),
  }),
]);
export type ComputerStatus = z.infer<typeof computerStatusSchema>;
export type AvailableComputer = Extract<ComputerStatus, { availability: "available" }>;

/** A still of the computer's screen; none while it is off or while a person has it (`hidden`). */
export const computerStillSchema = z.object({
  picture: z.string().nullable(),
  hidden: z.boolean(),
});
export type ComputerStill = z.infer<typeof computerStillSchema>;

/** A website's address without its scheme, in small letters, as the Bot's sign-ins are kept. */
export const siteNameSchema = z
  .string()
  .max(253)
  .regex(/^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/);

/** One website the Bot's browser is signed in to. */
export const computerSignInSchema = z.object({
  site: z.string(),
  /** `login`: the Bot filled in a saved login. `person`: somebody signed in on its computer. */
  how: z.enum(["login", "person"]),
  at: z.number(),
  /** A sign-out waits for the browser to start. */
  waiting: z.boolean(),
  /** The other addresses that share this sign-in and end with it, as far as they are known. */
  also: z.array(z.string()),
});
export type ComputerSignIn = z.infer<typeof computerSignInSchema>;

/**
 * The websites the Bot's browser is signed in to, the newest first. `kept` is false when the browser
 * forgets its sign-ins between two sessions, so there is no list to show.
 */
export const computerSignInsSchema = z.object({
  kept: z.boolean(),
  sites: z.array(computerSignInSchema),
});
export type ComputerSignIns = z.infer<typeof computerSignInsSchema>;

export const computerSignOutSchema = z.object({
  /** `waiting`: done when the browser starts next. `unknown`: the site was not on the list. */
  state: z.enum(["out", "waiting", "unknown"]),
  also: z.array(z.string()),
});

/** Whether the Bot's browser opens on its computer (and the computer starts when the Bot needs it). */
export const computerSettingsSchema = z.object({ browserOnScreen: z.boolean() });
export type ComputerSettings = z.infer<typeof computerSettingsSchema>;

/** A place a Bot's commands run in, by Hermes's key (`local`, `docker`, `ssh`, a plugin's own). */
export const commandPlaceNameSchema = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/);

/**
 * One place a Bot's commands can run: the server itself, a container, a cloud sandbox, another
 * computer or one a plugin adds. `label` and `description` are Hermes's English words, for a place
 * Novogent has none of its own for; `detail` is Hermes's note on what it still needs, or where it
 * runs (`user@host`).
 */
export const commandPlaceSchema = z.object({
  name: commandPlaceNameSchema,
  label: z.string(),
  description: z.string(),
  active: z.boolean(),
  status: z.enum(["ready", "needs-setup", "unavailable"]),
  detail: z.string().nullable(),
});
export type CommandPlace = z.infer<typeof commandPlaceSchema>;

export const commandPlacesSchema = z.object({ places: z.array(commandPlaceSchema) });
export type CommandPlaces = z.infer<typeof commandPlacesSchema>;

/** The server's sudo password, typed for a setup; it goes straight to Hermes and is never kept. */
export const setupPasswordSchema = secret(z.string().min(1).max(1024));

/**
 * Why the server closed a live view (`/screen/<botId>`), for the page to act on: try again at
 * once (`again`), wait for the computer to start (`off`), or stop trying.
 */
export const LIVE_CLOSE = {
  /** Another person took the computer over; this view goes on watching after it reconnects. */
  takenOver: 4000,
  off: 4001,
  dropped: 4002,
  /** The page's viewer changed on the server, or a newer view of the same page took its place. */
  again: 4100,
  signedOut: 4401,
  refused: 4403,
  unavailable: 4404,
} as const;
