import { z } from "zod";

import { profileNameSchema } from "./bots";
import { confirmedSchema } from "./models";
import { ownKey, secret } from "./secret";

// The model accounts Bots think with: connected services, the main Bot's model and the ways to
// connect another service. Hermes's provider words do not reach clients; a service id is the
// provider slug Hermes names it by, opaque to clients.

export const serviceIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/, "A service id is a Hermes provider slug");

/** How a service was connected, which is also how it is disconnected. */
export const SERVICE_KINDS = ["account", "key", "server", "local", "other"] as const;
export const serviceKindSchema = z.enum(SERVICE_KINDS);
export type ServiceKind = z.infer<typeof serviceKindSchema>;

/** One window of a plan: how much of it is left, and when it starts again. */
export const planWindowSchema = z.object({
  /** The period it covers, when Hermes's label names one; `session` is a window of a few hours. */
  period: z.enum(["session", "day", "week", "month"]).nullable(),
  /**
   * Set when the window caps one family of models only (Opus, large models), named as the
   * provider names it; such a window never stops the whole service.
   */
  family: z.string().nullable(),
  /** Hermes's own name for a window no period fits ("API key quota"), shown as it is. */
  label: z.string(),
  /** Percent left, 0 to 100. */
  left: z.number().int().min(0).max(100),
  resetsAt: z.date().nullable(),
});
export type PlanWindow = z.infer<typeof planWindowSchema>;

/** Where one account of a service with several stands: usable, resting at a limit, signed out or not reporting. */
export const PLAN_ACCOUNT_STATES = ["ready", "limited", "unavailable", "unknown"] as const;

/** One account's plan when a service has several accounts, each with its own limits. */
export const planAccountSchema = z.object({
  state: z.enum(PLAN_ACCOUNT_STATES),
  windows: z.array(planWindowSchema),
  /** When a resting account is whole again, when Hermes knows. */
  resetsAt: z.date().nullable(),
});
export type PlanAccount = z.infer<typeof planAccountSchema>;

/** How long before a sign-in ends an owner is told. */
export const SIGN_IN_WARNING_MS = 4 * 24 * 60 * 60_000;

export const serviceSchema = z.object({
  id: serviceIdSchema,
  name: z.string(),
  kind: serviceKindSchema,
  /** The main Bot thinks with this service now. */
  current: z.boolean(),
  models: z.array(z.string()),
  /**
   * What is left of a subscription plan, every window Hermes reports; with several accounts, the
   * account with the most room, since Hermes moves to it. Empty when Hermes has nothing to say.
   */
  plan: z.array(planWindowSchema),
  /** Each account's own plan once the service has several; empty with one. */
  planAccounts: z.array(planAccountSchema),
  /** The last reading of the plan and when it was taken, while a newer one cannot be had. */
  planLast: z.object({ windows: z.array(planWindowSchema), readAt: z.date() }).nullable(),
  /** Set while the whole service is at its limit: when it is back. */
  restingUntil: z.date().nullable(),
  /** Models of the service resting at their own limit, each with when it is back. */
  restingModels: z.array(z.object({ model: z.string(), until: z.date() })),
  /** The last characters of a saved key, for "Key ending in …". */
  keyEnding: z.string().nullable(),
  /** Where a model server is ("192.168.1.20:11434"). */
  host: z.string().nullable(),
  /** A model server on the company's own network: chats sent to it never leave. */
  private: z.boolean(),
  /** Each call to it is billed, rather than covered by a plan or answered by a server of your own. */
  perCall: z.boolean().optional(),
  /** Novogent can disconnect it; one set up outside Hermes's API cannot. */
  removable: z.boolean(),
  /**
   * Set while the service's sign-in has expired: it offers no models until someone signs in again,
   * and Bots on it stay on it. `account` names the account when Hermes knows it.
   */
  expiredSignIn: z.object({ account: z.string().nullable() }).nullable(),
  /** When the sign-in ends, where the service gives it an end; left out when nobody knows. */
  signInEnds: z.date().optional(),
});
export type Service = z.infer<typeof serviceSchema>;

export const modelChoiceSchema = z.object({
  service: serviceIdSchema,
  model: z.string().min(1).max(256),
});
export type ModelChoice = z.infer<typeof modelChoiceSchema>;

/** The helper jobs a model can be picked for: chat titles, chat summaries, reading pictures. */
export const helperTaskSchema = z.enum(["title_generation", "compression", "vision"]);
export type HelperTask = z.infer<typeof helperTaskSchema>;

/** A helper job's model; `choice` null means automatic. */
export const helperModelSchema = z.object({
  task: helperTaskSchema,
  choice: modelChoiceSchema.nullable(),
});
export type HelperModel = z.infer<typeof helperModelSchema>;

export const picturesSchema = z.object({
  /** A service that can draw is set up. */
  available: z.boolean(),
  on: z.boolean(),
  /** The drawing service's name as Hermes shows it. */
  via: z.string().nullable(),
});
export type PicturesState = z.infer<typeof picturesSchema>;

/** One backup model, tried in order when the model a Bot uses cannot answer. */
export const backupModelSchema = modelChoiceSchema.extend({
  /** A connected service still offers this model; one that does not is skipped. */
  ready: z.boolean(),
});
export type BackupModel = z.infer<typeof backupModelSchema>;

export const backupsSchema = z.object({
  models: z.array(backupModelSchema),
  /** A model whose limit ends within a couple of minutes is waited for instead of switched away from. */
  waitOutShortLimits: z.boolean(),
});
export type Backups = z.infer<typeof backupsSchema>;

/** The Bots a company that uses only plans would stop, each with the service billed per call. */
export const billedBotsSchema = z.array(
  z.object({ profile: profileNameSchema, service: z.string(), model: z.string() }),
);

/** At most this many backups: each one is a model Bots may switch to in a single message. */
export const MAX_BACKUPS = 8;

export const setBackupsInputSchema = z.object({
  models: z.array(modelChoiceSchema).max(MAX_BACKUPS),
  waitOutShortLimits: z.boolean(),
});

export const accountsOverviewSchema = z.object({
  /**
   * What the main Bot thinks with; null when it has no model that works. A model whose service's
   * sign-in expired stays, and that service's `expiredSignIn` says so.
   */
  defaultModel: modelChoiceSchema.nullable(),
  services: z.array(serviceSchema),
  backups: backupsSchema,
  pictures: picturesSchema,
  /** The signed-in person may change these (the superadmin); everyone else reads them. */
  canChange: z.boolean(),
});
export type AccountsOverview = z.infer<typeof accountsOverviewSchema>;

export const signInProviderIdSchema = z.string().regex(/^[a-z0-9][a-z0-9_.-]{0,63}$/);

export const keyNameSchema = z.string().regex(/^[A-Z][A-Z0-9_]{1,63}$/);

/** How an account signs in here: a code typed on the provider's page, or the provider's sign-in page. */
export const signInWaySchema = z.enum(["code", "page"]);
export type SignInWay = z.infer<typeof signInWaySchema>;

/** An account that signs in from here. */
export const signInOptionSchema = z.object({
  id: signInProviderIdSchema,
  name: z.string(),
  way: signInWaySchema,
  connected: z.boolean(),
});
export type SignInOption = z.infer<typeof signInOptionSchema>;

/**
 * An account Hermes signs in to only from a terminal on the server (by the provider's own rules),
 * with the command to run there.
 */
export const terminalSignInSchema = z.object({
  id: signInProviderIdSchema,
  name: z.string(),
  command: z.string(),
  connected: z.boolean(),
});
export type TerminalSignIn = z.infer<typeof terminalSignInSchema>;

/** A service that takes an API key. */
export const keyOptionSchema = z.object({
  key: keyNameSchema,
  service: serviceIdSchema,
  name: z.string(),
  /** Where a person gets a key, when Hermes knows. */
  keysUrl: z.string().nullable(),
  /** A key is saved already; another one is added beside it. */
  connected: z.boolean(),
});
export type KeyOption = z.infer<typeof keyOptionSchema>;

/** The ways to connect another service. */
export const connectWaysSchema = z.object({
  /** Accounts that sign in from here. */
  signIns: z.array(signInOptionSchema),
  /** Accounts that sign in only from a terminal on the server, each with its command. */
  terminal: z.array(terminalSignInSchema),
  /** Services Hermes knows whose setup needs files or cloud settings on the server, not offered here. */
  notHere: z.array(z.string()),
  /** Services that take an API key. */
  keys: z.array(keyOptionSchema),
});
export type ConnectWays = z.infer<typeof connectWaysSchema>;

export const signInSessionSchema = z.string().regex(/^[A-Za-z0-9_-]{8,128}$/);

export const signInStartSchema = z.object({
  session: signInSessionSchema,
  /** The code the person types on the provider's page; null when the page needs no code. */
  code: z.string().nullable(),
  /** The provider's page: where the code goes, or where the person signs in. */
  url: z.string(),
  expiresAt: z.date(),
});
export type SignInStart = z.infer<typeof signInStartSchema>;

export const signInSubmitInputSchema = z.object({
  provider: signInProviderIdSchema,
  session: signInSessionSchema,
  /** The address the sign-in page sent the person back to, or the code it showed. */
  code: secret(z.string().trim().min(1).max(4096)),
});

/** How a service's keys and accounts take turns. */
export const KEY_ORDERS = ["inOrder", "takeTurns", "leastUsed", "random"] as const;
export const keyOrderSchema = z.enum(KEY_ORDERS);
export type KeyOrder = z.infer<typeof keyOrderSchema>;

export const credentialIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

/** One key or signed-in account of a service. Its secret never leaves Hermes. */
export const credentialSchema = z.object({
  id: credentialIdSchema,
  kind: z.enum(["account", "key"]),
  /** The last characters of a key, for "Key ending in …". */
  ending: z.string().nullable(),
  /** `resting` after a limit, `signedOut` when a sign-in can no longer renew itself. */
  state: z.enum(["ok", "resting", "signedOut"]),
  /** How often Hermes picked it. */
  uses: z.number().int().min(0),
});
export type Credential = z.infer<typeof credentialSchema>;

/** Once a plan is used up: `stop` until it resets, or `keepGoing` on the account's paid extra usage. */
export const PLAN_OVERAGES = ["stop", "keepGoing"] as const;
export const planOverageSchema = z.enum(PLAN_OVERAGES);
export type PlanOverage = z.infer<typeof planOverageSchema>;

/** One service with its keys and accounts, for its own page. */
export const serviceDetailSchema = z.object({
  service: serviceSchema,
  credentials: z.array(credentialSchema),
  order: keyOrderSchema,
  /** How another key is added here, when the service takes keys. */
  key: keyOptionSchema.nullable(),
  /** How the account is signed in to (again) from here, when it can be. */
  signIn: signInOptionSchema.nullable(),
  /** The terminal command that signs in to the account, when only that can. */
  terminal: terminalSignInSchema.nullable(),
  /** What every Bot does once the plan is used up, for a plan that can go on into paid extra usage. */
  overage: planOverageSchema.nullable(),
});
export type ServiceDetail = z.infer<typeof serviceDetailSchema>;

export const setPlanOverageInputSchema = z.object({ overage: planOverageSchema });

export const addKeyInputSchema = z.object({
  service: serviceIdSchema,
  value: ownKey(secret(z.string().trim().min(1).max(4096))),
});

export const SIGN_IN_STATES = [
  "pending",
  "approved",
  "denied",
  "expired",
  "error",
  "cancelled",
] as const;
export const signInStateSchema = z.enum(SIGN_IN_STATES);
export type SignInState = z.infer<typeof signInStateSchema>;

/** Field-free refusals the accounts procedures declare, which clients translate. */
export const ACCOUNT_ERROR_CODES = [
  "SIGN_IN_DISABLED",
  "SIGN_IN_UNAVAILABLE",
  "SIGN_IN_CODE_REJECTED",
  "CREDENTIAL_UNKNOWN",
  "KEY_REJECTED",
  "KEY_UNKNOWN",
  "SERVER_ADDRESS",
  "SERVER_UNREACHABLE",
  "SERVER_NEEDS_KEY",
  "SERVER_KEY_REJECTED",
  "SERVER_NOT_MODELS",
  "SERVER_NO_MODELS",
  "SERVICE_UNKNOWN",
  "PICTURES_UNAVAILABLE",
] as const;
export type AccountErrorCode = (typeof ACCOUNT_ERROR_CODES)[number];

export const probeServerInputSchema = z.object({
  address: z.string().trim().min(1).max(2048),
  apiKey: secret(z.string().trim().max(4096)).optional(),
});

export const serverFoundSchema = z.object({
  baseUrl: z.string(),
  name: z.string(),
  host: z.string(),
  models: z.array(z.string()),
  private: z.boolean(),
});
export type ServerFound = z.infer<typeof serverFoundSchema>;

export const saveServerInputSchema = z.object({
  baseUrl: z.url({ protocol: /^https?$/ }).max(2048),
  model: z.string().min(1).max(256),
  apiKey: secret(z.string().trim().max(4096)).optional(),
});

export const setDefaultInputSchema = modelChoiceSchema.extend({ confirmed: confirmedSchema });

export const setHelperInputSchema = helperModelSchema.extend({ confirmed: confirmedSchema });
