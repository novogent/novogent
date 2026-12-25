import { z } from "zod";

/** An app's name in Hermes's catalog ("googlecalendar"). */
export const hostedAppSlugSchema = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,127}$/);
export const hostedAccountIdSchema = z.string().min(1).max(256);
/** The name a person gives an account, in the letters Hermes takes: a Bot chooses by it. */
export const hostedAccountNameSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,31}$/);
export const hostedOperationSchema = z.string().min(1).max(200);

/** An app Hermes connects through its maker, with the words the catalog has for it. */
export const hostedAppSchema = z.object({
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  category: z.string(),
});
export type HostedApp = z.infer<typeof hostedAppSchema>;

/** An account of such an app. Every Bot on the same computer reaches it. */
export const hostedAccountSchema = z.object({
  id: hostedAccountIdSchema,
  app: z.string(),
  /** `waiting`: its sign-in was never finished; `ended`: it needs a new one. */
  state: z.enum(["active", "waiting", "ended"]),
  /** The address or workspace the service knows it by. */
  label: z.string(),
  name: z.string().nullable(),
  connectedAt: z.string(),
});
export type HostedAccount = z.infer<typeof hostedAccountSchema>;

export const hostedAppsSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    apps: z.array(hostedAppSchema),
    accounts: z.array(hostedAccountSchema),
  }),
  z.object({ available: z.literal(false) }),
]);
export type HostedApps = z.infer<typeof hostedAppsSchema>;

/** What a Bot can do with an app; Hermes could not tell what an `unclassified` tool does. */
export const hostedToolSchema = z.object({
  name: z.string(),
  description: z.string(),
  does: z.enum(["read", "change", "delete", "unclassified"]),
});
export type HostedTool = z.infer<typeof hostedToolSchema>;

/**
 * Why nothing was started or changed: apps are off, the computer's Nous Research account must sign
 * in, or another account has the name.
 */
export const hostedRefusalSchema = z.enum(["unavailable", "sign_in", "name_taken", "failed"]);
export type HostedRefusal = z.infer<typeof hostedRefusalSchema>;

/**
 * How a sign-in stands. `unknown`: it ended and nothing shows whether the account is connected, so
 * the person checks again instead of signing in twice.
 */
export const hostedSignInSchema = z.discriminatedUnion("state", [
  z.object({
    state: z.literal("waiting"),
    operationId: hostedOperationSchema,
    accountId: hostedAccountIdSchema.nullable(),
    /** Where the person signs in; null while Hermes still asks for it. */
    url: z.url({ protocol: /^https$/ }).nullable(),
  }),
  z.object({ state: z.enum(["connected", "cancelled", "failed", "unknown"]) }),
]);
export type HostedSignIn = z.infer<typeof hostedSignInSchema>;

export const hostedConnectResultSchema = z.union([
  hostedSignInSchema,
  z.object({ state: z.literal("refused"), reason: hostedRefusalSchema }),
]);
export type HostedConnectResult = z.infer<typeof hostedConnectResultSchema>;

/** Whether a new name was saved, or why not. */
export const hostedRenameResultSchema = z.object({ refused: hostedRefusalSchema.nullable() });
