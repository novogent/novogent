import {
  connections,
  HermesApiError,
  mcp,
  vault,
  type HermesHub,
  type BotConnection as HermesBot,
} from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { companyBot } from "../company/identity";
import { CONNECTION_DIRECTORY, directoryConnection } from "../connection-directory";
import type { Context } from "../context";
import { personProcedure, protectedProcedure } from "../index";
import {
  addByAddressResultSchema,
  connectionAnswerSchema,
  connectionHealthSchema,
  connectionNameSchema,
  connectionOperationSchema,
  connectionsOverviewSchema,
  connectResultSchema,
  returnOriginSchema,
  signInIdSchema,
  signInReturnSchema,
  signInStateSchema,
  type BotConnection,
  type ConnectResult,
} from "../schemas/connections";
import { botIdSchema } from "../schemas/bots";
import { secret } from "../schemas/secret";

// Connections are per Bot: Hermes keeps each profile's MCP servers and their sign-ins in that
// profile, so every signed-in person may change them for any Bot, as with the Bot's chat.

const botInput = z.object({ botId: botIdSchema });
const connectionInput = botInput.extend({ connection: connectionNameSchema });

/**
 * The values of a connection card's answer a Bot may not fill, as `row: KEY`: those Hermes declares
 * a secret, and any the card does not declare, whose secrecy cannot be told.
 */
async function cardSecrets(
  bot: HermesBot,
  operationId: string,
  targets: readonly { name: string; values?: Record<string, string> | undefined }[],
): Promise<string[]> {
  const filled = targets.filter((target) => Object.keys(target.values ?? {}).length > 0);
  if (filled.length === 0) return [];
  const card = await connections.connectionStatus(bot, operationId).catch(() => null);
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

/** The page the service sends the browser back to; it hands the return to `finishSignIn`. */
const returnUrl = (origin: string, connection: string) =>
  `${origin.replace(/\/$/, "")}/connection-return/${encodeURIComponent(connection)}`;

/**
 * The sign-in comes back with its code to the return page, so it may only point at an origin this
 * installation serves; any other address would hand the code to a site Novogent does not control.
 * A Bot's call never sets it: the Bot can only guess it on the server, and a sign-in that came back
 * there would reach no page a person has open.
 */
function trustedReturn(context: Context, origin: string | undefined): string | null {
  if (origin === undefined || context.bot) return null;
  const wanted = new URL(origin).origin;
  if (!context.trustedOrigins.some((each) => new URL(each).origin === wanted)) {
    throw new ORPCError("BAD_REQUEST", {
      message: "This address is not one Novogent serves; open Novogent from its own address.",
    });
  }
  return wanted;
}

/**
 * A call with no return origin, as a Bot's is, cannot start a browser sign-in: the person signs in
 * on the Bot's Connections page, from the device the sign-in comes back to.
 */
function originForSignIn(origin: string | null, botId: string): string {
  if (origin) return origin;
  throw new ORPCError("BAD_REQUEST", {
    message: `This connection signs in in a browser, which returns to the person's own device: they connect it on the Bot's Connections page, /bots/${botId}/connections.`,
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

const toBotConnection = (server: mcp.BotServer): BotConnection => ({
  name: server.name,
  host: hostOf(server.url),
  signIn: server.auth === "oauth" ? "browser" : server.auth === "header" ? "key" : "none",
  enabled: server.enabled,
  managed: server.plugin !== null,
});

/** Running chats pick up a connection change now; a Hermes that cannot reload keeps it for the next chat. */
const reload = (bot: HermesBot) => mcp.reloadServers(bot).catch(() => undefined);

// Hermes's test connects to the server for real, and parallel tests stumble: one at a time per server.
const testLines = new WeakMap<HermesHub, Promise<unknown>>();
function inLine<T>(hub: HermesHub, run: () => Promise<T>): Promise<T> {
  const next = (testLines.get(hub) ?? Promise.resolve()).then(run, run);
  testLines.set(
    hub,
    next.catch(() => undefined),
  );
  return next;
}

async function signIn(
  hub: HermesHub,
  input: { bot: HermesBot; connection: string; owner: string; origin: string; added: boolean },
): Promise<ConnectResult> {
  try {
    const started = await mcp.serverSignIns(hub).start({
      bot: input.bot,
      server: input.connection,
      owner: input.owner,
      returnUrl: returnUrl(input.origin, input.connection),
      added: input.added,
    });
    if (started.id === null) {
      await reload(input.bot);
      return { state: "connected" };
    }
    return { state: "signing-in", signInId: started.id, url: started.url };
  } catch (error) {
    if (input.added && hub.isCurrent(input.bot)) {
      await mcp.removeServer(hub.api, input.bot.profile, input.connection).catch(() => undefined);
    }
    if (error instanceof mcp.ServerSignInError) return { state: "failed", reason: error.reason };
    if (error instanceof HermesApiError) {
      return { state: "failed", reason: mcp.signInFailure(String(error.detail ?? "")) };
    }
    throw error;
  }
}

export const connectionsRouter = {
  /** The connections Novogent offers by name and the connections this Bot has. */
  overview: protectedProcedure
    .input(botInput)
    .output(connectionsOverviewSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      try {
        const own = await mcp.botServers(hub.api, bot.profile);
        return {
          available: true as const,
          catalog: CONNECTION_DIRECTORY.map(({ name, signIn }) => ({ name, signIn })),
          connections: own.map(toBotConnection),
        };
      } catch (error) {
        if (error instanceof HermesApiError && error.status === 404) {
          return { available: false as const };
        }
        throw error;
      }
    }),

  /** What the Bot page tile says: how many connections are on, sign-ins still open, and their names. */
  summary: protectedProcedure
    .input(botInput)
    .output(
      z.discriminatedUnion("available", [
        z.object({
          available: z.literal(true),
          on: z.number().int(),
          connecting: z.number().int(),
          /** The connections the Bot has, for "Also for" on another Bot's connection. */
          names: z.array(connectionNameSchema),
        }),
        z.object({ available: z.literal(false) }),
      ]),
    )
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      try {
        const own = await mcp.botServers(hub.api, bot.profile);
        return {
          available: true as const,
          on: own.filter((server) => server.enabled).length,
          connecting: mcp.serverSignIns(hub).waiting(bot),
          names: own.map((server) => server.name),
        };
      } catch (error) {
        if (error instanceof HermesApiError && error.status === 404) {
          return { available: false as const };
        }
        throw error;
      }
    }),

  /** Connects to the server once and lists its tools; a failure says whether to sign in again. */
  health: protectedProcedure
    .input(connectionInput)
    .output(z.object({ health: connectionHealthSchema, tools: z.number().int() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      const own = await mcp.botServers(hub.api, bot.profile);
      const server = own.find((candidate) => candidate.name === input.connection);
      if (!server) return { health: "down" as const, tools: 0 };
      const result = await inLine(hub, () => mcp.testServer(hub.api, bot.profile, server));
      return { health: result.health, tools: result.tools.length };
    }),

  /**
   * Adds a connection Novogent offers by name to the Bot and starts its sign-in, or signs a
   * connection the Bot already has in again. The sign-in returns to `returnOrigin`'s return page.
   */
  connect: personProcedure
    .input(connectionInput.extend({ returnOrigin: returnOriginSchema }))
    .output(connectResultSchema)
    .handler(async ({ context, input }) => {
      // Checked before anything changes, so a refused sign-in leaves the Bot as it was.
      const origin = trustedReturn(context, input.returnOrigin);
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      const own = await mcp.botServers(hub.api, bot.profile);
      const existing = own.find((server) => server.name === input.connection);
      if (existing?.plugin) return { state: "failed" as const, reason: "not_allowed" as const };
      const entry = existing ? null : directoryConnection(input.connection);
      if (!existing && !entry) return { state: "failed" as const, reason: "not_allowed" as const };
      const auth = existing?.auth ?? (entry?.signIn === "browser" ? "oauth" : "none");
      const returnTo = auth === "oauth" ? originForSignIn(origin, input.botId) : null;
      if (entry) {
        await mcp.addServerByAddress(hub.api, bot.profile, {
          name: entry.name,
          url: entry.url,
          auth,
        });
      }
      if (!returnTo) {
        await reload(bot);
        return { state: "connected" as const };
      }
      return signIn(hub, {
        bot,
        connection: input.connection,
        owner: context.person.id,
        origin: returnTo,
        added: Boolean(entry),
      });
    }),

  /** Adds a connection by its address: open, with the person's key, or with a sign-in on its page. */
  addByAddress: personProcedure
    .input(
      botInput.extend({
        name: connectionNameSchema,
        url: z.url({ protocol: /^https?$/ }).max(2048),
        signIn: z.enum(["none", "key", "browser"]),
        key: secret(z.string().trim().min(1).max(8192)).optional(),
        returnOrigin: returnOriginSchema,
      }),
    )
    .output(addByAddressResultSchema)
    .handler(async ({ context, input }) => {
      // Checked before anything changes, so a refused sign-in leaves the Bot as it was.
      const origin = trustedReturn(context, input.returnOrigin);
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      const own = await mcp.botServers(hub.api, bot.profile);
      if (own.some((server) => server.name === input.name)) return { state: "taken" as const };
      const auth =
        input.signIn === "key" ? "header" : input.signIn === "browser" ? "oauth" : "none";
      const returnTo = auth === "oauth" ? originForSignIn(origin, input.botId) : null;
      await mcp.addServerByAddress(hub.api, bot.profile, {
        name: input.name,
        url: input.url,
        auth,
        ...(input.key ? { key: input.key } : {}),
      });
      if (!returnTo) {
        await reload(bot);
        return { state: "connected" as const };
      }
      return signIn(hub, {
        bot,
        connection: input.name,
        owner: context.person.id,
        origin: returnTo,
        added: true,
      });
    }),

  /** How a sign-in this person started is going; settles the connection when it is done. */
  signIn: personProcedure
    .input(botInput.extend({ signInId: signInIdSchema }))
    .output(signInStateSchema)
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      const status = await mcp.serverSignIns(hub).status(input.signInId, context.person.id, bot);
      if (status.status === "waiting") return { state: "waiting" as const };
      if (status.status === "done") {
        await reload(bot);
        return { state: "connected" as const };
      }
      if (status.added && status.profile && status.server) {
        await mcp.removeServer(hub.api, status.profile, status.server).catch(() => undefined);
      }
      return { state: "failed" as const, reason: status.reason };
    }),

  /** Stops a sign-in, and takes away a connection that was added only for it. */
  cancelSignIn: personProcedure
    .input(botInput.extend({ signInId: signInIdSchema }))
    .output(z.object({ cancelled: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      const target = await mcp.serverSignIns(hub).cancel(input.signInId, context.person.id, bot);
      if (target?.added) await mcp.removeServer(hub.api, target.profile, target.server);
      return { cancelled: target !== null };
    }),

  /**
   * The return page's hand-off: forwards the service's answer to Hermes, but only for a sign-in the
   * signed-in caller started for that connection and still open.
   */
  finishSignIn: personProcedure
    .input(
      z.object({
        connection: connectionNameSchema,
        state: z.string().min(1).max(2048),
        code: z.string().min(1).max(4096).optional(),
        error: z.string().min(1).max(512).optional(),
        iss: z.string().min(1).max(2048).optional(),
      }),
    )
    .output(z.object({ result: signInReturnSchema }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes();
      const result = await mcp.serverSignIns(hub).deliver({
        server: input.connection,
        owner: context.person.id,
        state: input.state,
        ...(input.code ? { code: input.code } : {}),
        ...(input.error ? { error: input.error } : {}),
        ...(input.iss ? { iss: input.iss } : {}),
      });
      return { result };
    }),

  setEnabled: protectedProcedure
    .input(connectionInput.extend({ enabled: z.boolean() }))
    .output(z.object({ enabled: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      await mcp.setServerEnabled(hub.api, bot.profile, input.connection, input.enabled);
      await reload(bot);
      return { enabled: input.enabled };
    }),

  /** Takes a connection away from the Bot. Its sign-in stays on the server, so adding it back is quick. */
  remove: protectedProcedure
    .input(connectionInput)
    .output(z.object({ removed: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      await mcp.removeServer(hub.api, bot.profile, input.connection);
      await reload(bot);
      return { removed: true };
    }),

  /** The current state of a connection the Bot asked for in its chat, or null once Hermes let it go. */
  operation: protectedProcedure
    .input(botInput.extend({ operationId: z.string().min(1).max(200) }))
    .output(connectionOperationSchema.nullable())
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      try {
        return await connections.connectionStatus(bot, input.operationId);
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
      const hub = await context.hermes(input.botId);
      const bot = companyBot(hub, input.botId);
      if (context.actor.kind === "bot") {
        const kept = await cardSecrets(bot, input.operationId, input.answer.targets);
        if (kept.length > 0)
          throw new ORPCError("BAD_REQUEST", {
            message:
              `${kept.join(", ")} ${kept.length === 1 ? "is a secret" : "are secrets"} only a person ` +
              "types, on the connection card in this chat and on their own device. Leave the " +
              "values out and tell the person the card waits for them.",
          });
      }
      return connections.respondConnection(bot, input.operationId, {
        finish: input.answer.finish,
        targets: input.answer.targets.map((target) => ({
          name: target.name,
          approved: target.approved,
          ...(target.values ? { env: target.values } : {}),
        })),
      });
    }),
};
