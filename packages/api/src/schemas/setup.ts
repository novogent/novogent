import { z } from "zod";

import { interfaceLanguageSchema } from "./appearance.ts";
import { botIdSchema, botSchema } from "./bots.ts";
import { STARTER_KINDS } from "./starters.ts";

// What a new installation still needs before its people can work with Bots, read by the welcome
// and by the home's check that sends a fresh installation there. Facts only; which step comes next
// is decided by the clients' shared logic (packages/core/src/onboarding).

export const SETUP_MODEL_STATES = ["ready", "missing", "unknown"] as const;
export const setupModelSchema = z.enum(SETUP_MODEL_STATES);
export type SetupModel = z.infer<typeof setupModelSchema>;

export const setupStateSchema = z.object({
  /** The signed-in person may connect models and shape the main Bot: the superadmin. */
  canSetUp: z.boolean(),
  /**
   * Whether the main Bot can think, as Hermes checks before a chat opens: `ready`, `missing`, or
   * `unknown` when Hermes did not answer in time.
   */
  model: setupModelSchema,
  /** The main Bot as every screen shows it. */
  main: botSchema,
  /** Every Bot with the conversations people have had with it; the main Bot first, then the busiest. */
  bots: z.array(z.object({ id: botIdSchema, chats: z.number().int().nonnegative() })),
  /** Conversations with any Bot, routine runs left out; null when Hermes could not count them. */
  chats: z.number().int().nonnegative().nullable(),
});
export type SetupState = z.infer<typeof setupStateSchema>;

// How ready the whole installation is, one item per capability it sets up, read by Settings and by
// the main Bot's setup skill (`setup.readiness`). `detail` is English for a Bot to repeat; screens
// word each item from its `reason`.

/** The capabilities, in the order Settings lists them and the main Bot goes through them. */
export const READINESS_ITEMS = [
  "mainModel",
  "botModels",
  "tools",
  "memory",
  "remoteAccess",
  "backups",
  "phone",
  "company",
  "hermes",
  "messaging",
  "voice",
  "computer",
] as const;
export const readinessItemIdSchema = z.enum(READINESS_ITEMS);
export type ReadinessItemId = z.infer<typeof readinessItemIdSchema>;

/** `unknown`: the item could not be read now (Hermes did not answer); the rest still answer. */
export const READINESS_STATES = [
  "ready",
  "missing",
  "attention",
  "unsupported",
  "unknown",
] as const;
export const readinessStateSchema = z.enum(READINESS_STATES);
export type ReadinessState = z.infer<typeof readinessStateSchema>;

/**
 * Whose input a fix needs: `none` (a Bot does it alone), the owner's `decision`, a `key` (asked
 * with `request_secret`), a `phone` (a QR scan or the device itself) or a `browser` sign-in.
 */
export const FIX_INPUTS = ["none", "decision", "key", "phone", "browser"] as const;
export const fixInputSchema = z.enum(FIX_INPUTS);
export type FixInput = z.infer<typeof fixInputSchema>;

/** Why an item stands where it does; each is one line of the Settings list. */
export const READINESS_REASONS = [
  "modelReady",
  "modelMissing",
  "botModelsReady",
  "botModelsMissing",
  "toolsReady",
  "toolsWaiting",
  "memoryOn",
  "memorySilent",
  "memoryHere",
  "memoryDocker",
  "memoryOutside",
  "memorySettingUp",
  "memorySetupFailed",
  "remoteReady",
  "remoteLan",
  "remoteLocal",
  "remoteNotInstalled",
  "backupsReady",
  "backupsNoKey",
  "backupsOff",
  "backupsNotYet",
  "backupsFailed",
  "backupsOnlyHere",
  "backupsSameVolume",
  "backupsCopyFailed",
  "backupsUnavailable",
  "phoneReady",
  "phoneMissing",
  "companyReady",
  "companyNew",
  "hermesCurrent",
  "hermesUpdate",
  "hermesUpdating",
  "hermesOutlived",
  "hermesUpdateElsewhere",
  "hermesUntested",
  "hermesAffects",
  "messagingNone",
  "messagingConnected",
  "messagingProblem",
  "voiceReady",
  "voiceOff",
  "voiceBroken",
  "voiceSettingUp",
  "computerReady",
  "computerOff",
  "computerNotLinux",
  "computerUnavailable",
  "unread",
  "ownerReady",
  "ownerNotReady",
] as const;
export const readinessReasonSchema = z.enum(READINESS_REASONS);
export type ReadinessReason = z.infer<typeof readinessReasonSchema>;

/** One way to fix an item: the procedure that does it (null when nothing in Novogent does). */
export const readinessFixSchema = z.object({
  /** The action's dotted name, as `run_novogent_action` takes it. */
  action: z.string().nullable(),
  input: fixInputSchema,
  /** The Bot the fix is for, when it is one Bot's. */
  botId: botIdSchema.nullable(),
  /** What it concerns within the item: a tool family, a messaging app. */
  subject: z.string().nullable(),
});
export type ReadinessFix = z.infer<typeof readinessFixSchema>;

export const readinessItemSchema = z.object({
  id: readinessItemIdSchema,
  state: readinessStateSchema,
  /** Nothing is missing when it is not set up: messaging apps, voice, a Bot's computer. */
  optional: z.boolean(),
  reason: readinessReasonSchema,
  /** The Bots it concerns, by the name people know them by. */
  bots: z.array(z.object({ id: botIdSchema, name: z.string() })),
  /** How many of what `reason` counts (tools waiting, apps connected, devices). */
  count: z.number().int().nonnegative(),
  /** What exactly stands or is missing, in English, with the actions that fix it. */
  detail: z.string(),
  fixes: z.array(readinessFixSchema),
});
export type ReadinessItem = z.infer<typeof readinessItemSchema>;

export const readinessSchema = z.object({
  /** The main Bot, which finishes the setup in its chat; null when Hermes did not answer. */
  main: z.object({ id: botIdSchema, name: z.string() }).nullable(),
  items: z.array(readinessItemSchema),
});
export type Readiness = z.infer<typeof readinessSchema>;

/** A starting point for the welcome, never an account type. */
export const WORKSPACE_PURPOSES = ["personal", "study", "freelance", "company", "custom"] as const;
export type WorkspacePurpose = (typeof WORKSPACE_PURPOSES)[number];
export const beginSetupInputSchema = z.object({
  language: interfaceLanguageSchema,
  purpose: z.enum(WORKSPACE_PURPOSES),
});

/** The steps the main Bot takes the owner through after the welcome, in their order. */
export const ONBOARDING_STEPS = ["firstWork", "preferences", "team", "memory", "safety"] as const;
export const onboardingStepSchema = z.enum(ONBOARDING_STEPS);
export type OnboardingStep = z.infer<typeof onboardingStepSchema>;

export const onboardingStepStateSchema = z.enum(["open", "done", "skipped"]);
export type OnboardingStepState = z.infer<typeof onboardingStepStateSchema>;

/** The owner's setup with the main Bot: the steps of the purpose they chose and how each stands. */
export const onboardingSchema = z.object({
  /** The main Bot that leads it. */
  botId: botIdSchema,
  purpose: z.enum(WORKSPACE_PURPOSES).nullable(),
  /** `running` until every step is settled (`done`) or the owner ends it (`closed`). */
  status: z.enum(["running", "done", "closed"]),
  steps: z.array(z.object({ id: onboardingStepSchema, state: onboardingStepStateSchema })),
});
export type Onboarding = z.infer<typeof onboardingSchema>;

/** What the ways to start an owner's first piece of work are worded from. */
export const firstWorkSchema = z.object({
  /** Null when the owner chose none. */
  purpose: z.enum(WORKSPACE_PURPOSES).nullable(),
  /** What the main Bot has connected and can read; null while nothing is. */
  reads: z.enum(STARTER_KINDS).nullable(),
});
export type FirstWork = z.infer<typeof firstWorkSchema>;

export const startOnboardingInputSchema = z.object({
  /** Left out, the purpose chosen before stays; null for none. */
  purpose: z.enum(WORKSPACE_PURPOSES).nullable().optional(),
});

export const markStepInputSchema = z.object({
  step: onboardingStepSchema,
  /** `skipped` when the owner does not want it; `open` brings it back. */
  state: onboardingStepStateSchema,
});

/** Whether the main Bot started it: false for a company already set up, or made from a template. */
export const beginSetupSchema = z.object({ started: z.boolean() });
