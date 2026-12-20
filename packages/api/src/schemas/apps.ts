import { z } from "zod";

import { secretValues } from "./secret";

/** An app's name in Hermes (one Novogent offers by name or one added by its address). */
export const appNameSchema = z.string().regex(/^[a-z0-9][a-z0-9_.-]{0,63}$/);

/** One value the person types when adding an app; the key is the name Hermes declares. */
export const appFieldSchema = z.object({
  key: z.string().max(128),
  prompt: z.string(),
  required: z.boolean(),
});

/** An app Novogent offers a Bot by name; its description is the `apps.about.<name>` translation. */
export const catalogAppSchema = z.object({
  name: appNameSchema,
  /** `browser`: the person signs in on the app's own page; `none`: it works once added. */
  signIn: z.enum(["browser", "none"]),
});
export type CatalogApp = z.infer<typeof catalogAppSchema>;

/** An app one Bot has. */
export const botAppSchema = z.object({
  name: appNameSchema,
  /** The host it connects to, for an app added by its address. */
  host: z.string().nullable(),
  signIn: z.enum(["browser", "key", "none"]),
  enabled: z.boolean(),
  /** Set when a plugin brought the app: the person cannot change or remove it. */
  managed: z.boolean(),
});
export type BotApp = z.infer<typeof botAppSchema>;

export const appsOverviewSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    catalog: z.array(catalogAppSchema),
    apps: z.array(botAppSchema),
  }),
  /** This Hermes serves no apps API. */
  z.object({ available: z.literal(false) }),
]);
export type AppsOverview = z.infer<typeof appsOverviewSchema>;

export const appHealthSchema = z.enum(["ok", "signin", "down"]);
export type AppHealth = z.infer<typeof appHealthSchema>;

/** Why a sign-in did not finish. */
export const signInFailureSchema = z.enum([
  "not_allowed",
  "insecure_return",
  "expired",
  "rejected",
  "failed",
]);
export type SignInFailure = z.infer<typeof signInFailureSchema>;

/** An opaque handle for one sign-in this person started. */
export const signInIdSchema = z.string().regex(/^[A-Za-z0-9_-]{24}$/);

const signingIn = {
  /** The person signs in at `url` (opened in a new tab); poll `signIn` until it settles. */
  signingIn: z.object({ state: z.literal("signing-in"), signInId: signInIdSchema, url: z.url() }),
  connected: z.object({ state: z.literal("connected") }),
  failed: z.object({ state: z.literal("failed"), reason: signInFailureSchema }),
};

export const connectResultSchema = z.discriminatedUnion("state", [
  signingIn.signingIn,
  signingIn.connected,
  signingIn.failed,
]);
export type ConnectResult = z.infer<typeof connectResultSchema>;

/** Adding by address also answers that the Bot already has an app of that name. */
export const addByAddressResultSchema = z.discriminatedUnion("state", [
  signingIn.signingIn,
  signingIn.connected,
  signingIn.failed,
  z.object({ state: z.literal("taken") }),
]);

export const signInStateSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("waiting") }),
  z.object({ state: z.literal("connected") }),
  z.object({ state: z.literal("failed"), reason: signInFailureSchema }),
]);
export type SignInState = z.infer<typeof signInStateSchema>;

/** What the browser's return page reports after handing the sign-in back to Hermes. */
export const signInReturnSchema = z.enum(["received", "expired", "used", "refused", "failed"]);
export type SignInReturn = z.infer<typeof signInReturnSchema>;

/**
 * The values typed for an app; each one is kept in the Bot's settings and never shown again. Which
 * are secrets Hermes says per value where it says so at all, so the record carries the mark and the
 * procedure that takes it tells a Bot's values apart.
 */
export const appValuesSchema = secretValues(
  z
    .record(z.string().regex(/^[A-Z][A-Z0-9_]{0,127}$/), z.string().trim().min(1).max(8192))
    .refine((values) => Object.keys(values).length <= 16),
);

/**
 * The web origin the person uses Novogent on; an app's browser sign-in returns to it. Only that
 * person's own device knows it, so a Bot's call leaves it out and cannot start such a sign-in.
 */
export const returnOriginSchema = z
  .url({ protocol: /^https?$/ })
  .refine((value) => new URL(value).origin === value.replace(/\/$/, ""), "An origin only")
  .meta({
    description:
      "Sent only by a person's own device: where an app's browser sign-in returns. Leave it out.",
  })
  .optional();

/** One row of a connection card a Bot opened in its chat. */
export const connectionTargetSchema = z.object({
  name: z.string(),
  /** `app`: an MCP server added by its address; `partner`: reached through Hermes's partner service. */
  kind: z.enum(["app", "partner", "plugin", "skill"]),
  action: z.enum(["sign-in", "sign-in-again", "connect", "add", "turn-on"]),
  state: z.enum(["waiting", "started", "connected", "skipped", "failed", "expired"]),
  resolved: z.boolean(),
  signInUrl: z.url().nullable(),
  fields: z.array(appFieldSchema.extend({ secret: z.boolean() })),
  title: z.string(),
  description: z.string(),
});
export type ConnectionTarget = z.infer<typeof connectionTargetSchema>;

/** A connection a Bot asked for in its chat, as its card shows it. */
export const connectionOperationSchema = z.object({
  id: z.string().min(1).max(200),
  seq: z.number(),
  deadlineAt: z.number(),
  settled: z.boolean(),
  targets: z.array(connectionTargetSchema),
  suggested: z.array(z.string()),
});
export type ConnectionOperation = z.infer<typeof connectionOperationSchema>;

export const connectionAnswerSchema = z.object({
  targets: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        approved: z.boolean(),
        values: appValuesSchema.optional(),
      }),
    )
    .max(50),
  finish: z.boolean(),
});
