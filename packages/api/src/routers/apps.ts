import { apps, connections, HermesApiError, vault, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { APP_DIRECTORY, directoryApp } from "../app-directory";
import { personProcedure, protectedProcedure } from "../index";
import {
  addByAddressResultSchema,
  appHealthSchema,
  appNameSchema,
  appsOverviewSchema,
  connectionAnswerSchema,
  connectionOperationSchema,
  connectResultSchema,
  returnOriginSchema,
  signInIdSchema,
  signInReturnSchema,
  signInStateSchema,
  type BotApp,
  type ConnectResult,
} from "../schemas/apps";
import { botIdSchema } from "../schemas/bots";
import { secret } from "../schemas/secret";

// Apps are per Bot: Hermes keeps each profile's MCP servers and their sign-ins in that profile, so
// every signed-in person may change them for any Bot, as with the Bot's chat.

const botInput = z.object({ botId: botIdSchema });
const appInput = botInput.extend({ app: appNameSchema });

/**
 * The values of a connection card's answer a Bot may not fill, as `row: KEY`: those Hermes declares
 * a secret, and any the card does not declare, whose secrecy cannot be told.
 */
async function cardSecrets(
  hub: HermesHub,
  botId: string,
  operationId: string,
  targets: readonly { name: string; values?: Record<string, string> | undefined }[],
): Promise<string[]> {
  const filled = targets.filter((target) => Object.keys(target.values ?? {}).length > 0);
  if (filled.length === 0) return [];
  const card = await connections.connectionStatus(hub.bot(botId), operationId).catch(() => null);
  return filled.flatMap((target) => {
    const row = card?.targets.find((each) => each.name === target.name);
    const open = new Set(
      (row?.fields ?? []).filter((field) => !field.secret).map((field) => field.key),
    );
    return Object.keys(target.values ?? {})
      .filter((key) => !open.has(key))
      .map((key) => `${target.name}: ${key}`);
  });
}

/** The page the app sends the browser back to; it hands the return to `finishSignIn`. */
const returnUrl = (origin: string, app: string) =>
  `${origin.replace(/\/$/, "")}/app-return/${encodeURIComponent(app)}`;

/**
 * The sign-in comes back with its code to the return page, so it may only point at an origin this
 * installation serves; any other address would hand the code to a site Novogent does not control.
 */
function trustedReturn(origin: string | undefined, trusted: readonly string[]): string | null {
  if (origin === undefined) return null;
  const wanted = new URL(origin).origin;
  if (!trusted.some((each) => new URL(each).origin === wanted)) {
    throw new ORPCError("BAD_REQUEST", {
      message: "This address is not one Novogent serves; open Novogent from its own address.",
    });
  }
  return wanted;
}

/**
 * A call with no return origin, as a Bot's is, cannot start a browser sign-in: the person signs in
 * on the Bot's Apps page, from the device the sign-in comes back to.
 */
function originForSignIn(origin: string | null, botId: string): string {
  if (origin) return origin;
  throw new ORPCError("BAD_REQUEST", {
    message: `This app signs in in a browser, which returns to the person's own device: they connect it on the Bot's Apps page, /bots/${botId}/apps.`,
  });
}

const hostOf = (url: string | null) => {
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
};

const toBotApp = (app: apps.BotApp): BotApp => ({
  name: app.name,
  host: hostOf(app.url),
  signIn: app.auth === "oauth" ? "browser" : app.auth === "header" ? "key" : "none",
  enabled: app.enabled,
  managed: app.plugin !== null,
});

/** Running chats pick up an app change now; a Hermes that cannot reload keeps it for the next chat. */
const reload = (hub: HermesHub, profile: string) =>
  apps.reloadApps(hub.bot(profile)).catch(() => undefined);

// Hermes's test connects to the app for real, and parallel tests stumble: one at a time per server.
let testLine: Promise<unknown> = Promise.resolve();
function inLine<T>(run: () => Promise<T>): Promise<T> {
  const next = testLine.then(run, run);
  testLine = next.catch(() => undefined);
  return next;
}

async function signIn(
  hub: HermesHub,
  input: { profile: string; app: string; owner: string; origin: string; added: boolean },
): Promise<ConnectResult> {
  try {
    const started = await apps.appSignIns(hub.api).start({
      profile: input.profile,
      app: input.app,
      owner: input.owner,
      returnUrl: returnUrl(input.origin, input.app),
      added: input.added,
    });
    if (started.id === null) {
      await reload(hub, input.profile);
      return { state: "connected" };
    }
    return { state: "signing-in", signInId: started.id, url: started.url };
  } catch (error) {
    if (input.added) await apps.removeApp(hub.api, input.profile, input.app).catch(() => undefined);
    if (error instanceof apps.AppSignInError) return { state: "failed", reason: error.reason };
    if (error instanceof HermesApiError) {
      return { state: "failed", reason: apps.signInFailure(String(error.detail ?? "")) };
    }
    throw error;
  }
}

export const appsRouter = {
  /** The apps Novogent offers by name and the apps this Bot has. */
  overview: protectedProcedure
    .input(botInput)
    .output(appsOverviewSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      try {
        const own = await apps.botApps(hub.api, input.botId);
        return {
          available: true as const,
          catalog: APP_DIRECTORY.map(({ name, signIn }) => ({ name, signIn })),
          apps: own.map(toBotApp),
        };
      } catch (error) {
        if (error instanceof HermesApiError && error.status === 404) {
          return { available: false as const };
        }
        throw error;
      }
    }),

  /** What the Bot page tile says: how many apps are on, sign-ins still open, and their names. */
  summary: protectedProcedure
    .input(botInput)
    .output(
      z.discriminatedUnion("available", [
        z.object({
          available: z.literal(true),
          on: z.number().int(),
          connecting: z.number().int(),
          /** The apps the Bot has, for "Also for" on another Bot's app. */
          names: z.array(appNameSchema),
        }),
        z.object({ available: z.literal(false) }),
      ]),
    )
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      try {
        const own = await apps.botApps(hub.api, input.botId);
        return {
          available: true as const,
          on: own.filter((app) => app.enabled).length,
          connecting: apps.appSignIns(hub.api).waiting(input.botId),
          names: own.map((app) => app.name),
        };
      } catch (error) {
        if (error instanceof HermesApiError && error.status === 404) {
          return { available: false as const };
        }
        throw error;
      }
    }),

  /** Connects to the app once and lists its tools; a failure says whether to sign in again. */
  health: protectedProcedure
    .input(appInput)
    .output(z.object({ health: appHealthSchema, tools: z.number().int() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const own = await apps.botApps(hub.api, input.botId);
      const app = own.find((candidate) => candidate.name === input.app);
      if (!app) return { health: "down" as const, tools: 0 };
      const result = await inLine(() => apps.testApp(hub.api, input.botId, app));
      return { health: result.health, tools: result.tools.length };
    }),

  /**
   * Adds an app Novogent offers by name to the Bot and starts its sign-in, or signs an app the Bot
   * already has in again. The sign-in returns to `returnOrigin`'s return page.
   */
  connect: personProcedure
    .input(appInput.extend({ returnOrigin: returnOriginSchema }))
    .output(connectResultSchema)
    .handler(async ({ context, input }) => {
      // Checked before anything changes, so a refused sign-in leaves the Bot as it was.
      const origin = trustedReturn(input.returnOrigin, context.trustedOrigins);
      const hub = await context.hermes();
      const own = await apps.botApps(hub.api, input.botId);
      const existing = own.find((app) => app.name === input.app);
      if (existing?.plugin) return { state: "failed" as const, reason: "not_allowed" as const };
      const entry = existing ? null : directoryApp(input.app);
      if (!existing && !entry) return { state: "failed" as const, reason: "not_allowed" as const };
      const auth = existing?.auth ?? (entry?.signIn === "browser" ? "oauth" : "none");
      const returnTo = auth === "oauth" ? originForSignIn(origin, input.botId) : null;
      if (entry) {
        await apps.addAppByAddress(hub.api, input.botId, {
          name: entry.name,
          url: entry.url,
          auth,
        });
      }
      if (!returnTo) {
        await reload(hub, input.botId);
        return { state: "connected" as const };
      }
      return signIn(hub, {
        profile: input.botId,
        app: input.app,
        owner: context.person.id,
        origin: returnTo,
        added: Boolean(entry),
      });
    }),

  /** Adds an app by its address: open, with the person's key, or with a sign-in on its page. */
  addByAddress: personProcedure
    .input(
      botInput.extend({
        name: appNameSchema,
        url: z.url({ protocol: /^https?$/ }).max(2048),
        signIn: z.enum(["none", "key", "browser"]),
        key: secret(z.string().trim().min(1).max(8192)).optional(),
        returnOrigin: returnOriginSchema,
      }),
    )
    .output(addByAddressResultSchema)
    .handler(async ({ context, input }) => {
      // Checked before anything changes, so a refused sign-in leaves the Bot as it was.
      const origin = trustedReturn(input.returnOrigin, context.trustedOrigins);
      const hub = await context.hermes();
      const own = await apps.botApps(hub.api, input.botId);
      if (own.some((app) => app.name === input.name)) return { state: "taken" as const };
      const auth =
        input.signIn === "key" ? "header" : input.signIn === "browser" ? "oauth" : "none";
      const returnTo = auth === "oauth" ? originForSignIn(origin, input.botId) : null;
      await apps.addAppByAddress(hub.api, input.botId, {
        name: input.name,
        url: input.url,
        auth,
        ...(input.key ? { key: input.key } : {}),
      });
      if (!returnTo) {
        await reload(hub, input.botId);
        return { state: "connected" as const };
      }
      return signIn(hub, {
        profile: input.botId,
        app: input.name,
        owner: context.person.id,
        origin: returnTo,
        added: true,
      });
    }),

  /** How a sign-in this person started is going; settles the app when it is done. */
  signIn: personProcedure
    .input(botInput.extend({ signInId: signInIdSchema }))
    .output(signInStateSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const status = await apps.appSignIns(hub.api).status(input.signInId, context.person.id);
      if (status.status === "waiting") return { state: "waiting" as const };
      if (status.status === "done") {
        await reload(hub, status.profile);
        return { state: "connected" as const };
      }
      if (status.added && status.profile && status.app) {
        await apps.removeApp(hub.api, status.profile, status.app).catch(() => undefined);
      }
      return { state: "failed" as const, reason: status.reason };
    }),

  /** Stops a sign-in, and takes away an app that was added only for it. */
  cancelSignIn: personProcedure
    .input(botInput.extend({ signInId: signInIdSchema }))
    .output(z.object({ cancelled: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const target = await apps.appSignIns(hub.api).cancel(input.signInId, context.person.id);
      if (target?.added) await apps.removeApp(hub.api, target.profile, target.app);
      return { cancelled: target !== null };
    }),

  /**
   * The return page's hand-off: forwards the app's answer to Hermes, but only for a sign-in the
   * signed-in caller started for that app and still open.
   */
  finishSignIn: personProcedure
    .input(
      z.object({
        app: appNameSchema,
        state: z.string().min(1).max(2048),
        code: z.string().min(1).max(4096).optional(),
        error: z.string().min(1).max(512).optional(),
        iss: z.string().min(1).max(2048).optional(),
      }),
    )
    .output(z.object({ result: signInReturnSchema }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const result = await apps.appSignIns(hub.api).deliver({
        app: input.app,
        owner: context.person.id,
        state: input.state,
        ...(input.code ? { code: input.code } : {}),
        ...(input.error ? { error: input.error } : {}),
        ...(input.iss ? { iss: input.iss } : {}),
      });
      return { result };
    }),

  setEnabled: protectedProcedure
    .input(appInput.extend({ enabled: z.boolean() }))
    .output(z.object({ enabled: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      await apps.setAppEnabled(hub.api, input.botId, input.app, input.enabled);
      await reload(hub, input.botId);
      return { enabled: input.enabled };
    }),

  /** Takes an app away from the Bot. Its sign-in stays on the server, so adding it back is quick. */
  remove: protectedProcedure
    .input(appInput)
    .output(z.object({ removed: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      await apps.removeApp(hub.api, input.botId, input.app);
      await reload(hub, input.botId);
      return { removed: true };
    }),

  /** The current state of a connection the Bot asked for in its chat, or null once Hermes let it go. */
  connection: protectedProcedure
    .input(botInput.extend({ operationId: z.string().min(1).max(200) }))
    .output(connectionOperationSchema.nullable())
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      try {
        return await connections.connectionStatus(hub.bot(input.botId), input.operationId);
      } catch (error) {
        // Hermes refuses an operation that settled or is not this Bot Chat's: there is no card left.
        if (vault.gatewayErrorCode(error) !== null) return null;
        throw error;
      }
    }),

  /**
   * Answers a connection card: each row approved (with its values) or skipped, and Continue. A
   * Bot's own input fills only the values that are not secrets; the card takes those from a person.
   */
  respond: protectedProcedure
    .input(
      botInput.extend({ operationId: z.string().min(1).max(200), answer: connectionAnswerSchema }),
    )
    .output(z.object({ settled: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      if (context.actor.kind === "bot") {
        const kept = await cardSecrets(hub, input.botId, input.operationId, input.answer.targets);
        if (kept.length > 0)
          throw new ORPCError("BAD_REQUEST", {
            message:
              `${kept.join(", ")} ${kept.length === 1 ? "is a secret" : "are secrets"} only a person ` +
              "types, on the connection card in this chat and on their own device. Leave the " +
              "values out and tell the person the card waits for them.",
          });
      }
      return connections.respondConnection(hub.bot(input.botId), input.operationId, {
        finish: input.answer.finish,
        targets: input.answer.targets.map((target) => ({
          name: target.name,
          approved: target.approved,
          ...(target.values ? { env: target.values } : {}),
        })),
      });
    }),
};
