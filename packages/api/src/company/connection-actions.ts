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

import { directoryConnection } from "../connection-directory";
import {
  addByAddressResultSchema,
  connectionAnswerSchema,
  connectionHealthSchema,
  connectionNameSchema,
  connectionOperationSchema,
  connectionToolChoiceSchema,
  connectionToolNameSchema,
  connectionToolsSchema,
  botConnectionSchema,
  connectResultSchema,
  returnOriginSchema,
  signInIdSchema,
  signInReturnSchema,
  signInStateSchema,
  type BotConnection,
  type ConnectResult,
  type ConnectionOperation,
} from "../schemas/connections";
import { secret } from "../schemas/secret";

// Hermes's MCP loopback callback cannot reach a companion from the primary browser.
export function companionCard(card: ConnectionOperation): ConnectionOperation {
  return {
    ...card,
    targets: card.targets.map((row) =>
      row.kind === "connection" ? { ...row, signInUrl: null } : row,
    ),
  };
}

/** The page the service sends the browser back to; it hands the return to `finishSignIn`. */
const returnUrl = (origin: string, connection: string) =>
  `${origin.replace(/\/$/, "")}/connection-return/${encodeURIComponent(connection)}`;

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
  input: {
    bot: HermesBot;
    connection: string;
    owner: string;
    origin: string;
    added: boolean;
    lifetime?: AbortSignal;
  },
): Promise<ConnectResult> {
  try {
    const started = await mcp.serverSignIns(hub).start({
      bot: input.bot,
      server: input.connection,
      owner: input.owner,
      returnUrl: returnUrl(input.origin, input.connection),
      added: input.added,
      ...(input.lifetime ? { lifetime: input.lifetime } : {}),
    });
    if (started.id === null) {
      mcp.refreshServers(input.bot);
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

const connection = connectionNameSchema;
const owner = z.uuid();
const signInId = signInIdSchema;
const origin = returnOriginSchema.unwrap().nullable();
const operationId = z.string().min(1).max(200);
export const byAddress = z.strictObject({
  name: connection,
  url: z.url({ protocol: /^https?$/ }).max(2048),
  signIn: z.enum(["none", "key", "browser"]),
  key: secret(z.string().trim().min(1).max(8192)).optional(),
});
export const callback = z.strictObject({
  connection,
  state: z.string().min(1).max(2048),
  code: z.string().min(1).max(4096).optional(),
  error: z.string().min(1).max(512).optional(),
  iss: z.string().min(1).max(2048).optional(),
});
export const connectionAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("list") }),
  /** How each connection stands as Hermes last saw it, without connecting to any. */
  z.strictObject({ op: z.literal("states") }),
  z.strictObject({ op: z.literal("health"), connection }),
  z.strictObject({ op: z.literal("connect"), owner, origin, connection }),
  byAddress.extend({ op: z.literal("add"), owner, origin }),
  z.strictObject({ op: z.literal("status"), signInId, owner }),
  z.strictObject({ op: z.literal("cancel"), signInId, owner }),
  callback.extend({ op: z.literal("finish"), signInId, owner }),
  z.strictObject({ op: z.literal("enable"), connection, enabled: z.boolean() }),
  z.strictObject({ op: z.literal("remove"), connection }),
  z.strictObject({ op: z.literal("tools"), connection }),
  z.strictObject({
    op: z.literal("chooseTools"),
    connection,
    ...connectionToolChoiceSchema.shape,
  }),
  /** Hermes's own stop inside one chat, for a connection whose calls cost something; 0 is none. */
  z.strictObject({
    op: z.literal("chatLimit"),
    connection,
    limit: z.number().nonnegative(),
    unit: z.enum(["USD", "credits"]),
    costs: z.record(connectionToolNameSchema, z.number().nonnegative()),
  }),
  z.strictObject({ op: z.literal("operation"), operationId }),
  z.strictObject({ op: z.literal("respond"), operationId, answer: connectionAnswerSchema }),
]);
export type ConnectionAction = z.infer<typeof connectionAction>;

export const connectionResult = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("list"),
    servers: z.array(botConnectionSchema.strict()).nullable(),
    waiting: z.int().nonnegative(),
  }),
  z.strictObject({
    op: z.literal("states"),
    states: z.array(
      z.strictObject({
        name: z.string(),
        state: z.enum(["ok", "signIn", "down", "slow", "off", "unknown"]),
      }),
    ),
  }),
  z.strictObject({
    op: z.literal("health"),
    health: connectionHealthSchema,
    tools: z.int().nonnegative(),
  }),
  z.strictObject({ op: z.literal("connect"), result: connectResultSchema.nullable() }),
  z.strictObject({ op: z.literal("add"), result: addByAddressResultSchema.nullable() }),
  z.strictObject({ op: z.literal("status"), result: signInStateSchema }),
  z.strictObject({ op: z.literal("cancel"), cancelled: z.boolean() }),
  z.strictObject({ op: z.literal("finish"), result: signInReturnSchema }),
  z.strictObject({ op: z.literal("enable"), enabled: z.boolean() }),
  z.strictObject({ op: z.literal("remove"), removed: z.boolean() }),
  z.strictObject({ op: z.literal("tools"), offer: connectionToolsSchema }),
  z.strictObject({ op: z.literal("chooseTools"), saved: z.boolean() }),
  z.strictObject({ op: z.literal("chatLimit"), saved: z.literal(true) }),
  z.strictObject({ op: z.literal("operation"), card: connectionOperationSchema.nullable() }),
  z.strictObject({ op: z.literal("respond"), settled: z.boolean() }),
]);
export type ConnectionResult = z.infer<typeof connectionResult>;

export async function executeConnection(
  hub: HermesHub,
  profile: string,
  input: ConnectionAction,
  lifetime?: AbortSignal,
): Promise<ConnectionResult> {
  const { op } = input;
  const bot = hub.bot(profile);
  try {
    switch (op) {
      case "list": {
        const own = await mcp.botServers(hub.api, profile);
        return {
          op,
          servers: own.map(toBotConnection),
          waiting: mcp.serverSignIns(hub).waiting(bot),
        };
      }
      case "states":
        return { op, states: await mcp.serverStates(bot) };
      case "health": {
        const server = (await mcp.botServers(hub.api, profile)).find(
          (s) => s.name === input.connection,
        );
        if (!server) return { op, health: "down", tools: 0 };
        const result = await inLine(hub, () => mcp.testServer(hub.api, profile, server));
        return { op, health: result.health, tools: result.tools.length };
      }
      case "connect":
      case "add": {
        const name = op === "connect" ? input.connection : input.name;
        const existing = (await mcp.botServers(hub.api, profile)).find((s) => s.name === name);
        if (op === "add" && existing) return { op, result: { state: "taken" } };
        const entry = op === "connect" && !existing ? directoryConnection(name) : null;
        if (existing?.plugin || (op === "connect" && !entry && !existing))
          return { op, result: { state: "failed", reason: "not_allowed" } };
        const auth =
          op === "add"
            ? input.signIn === "key"
              ? "header"
              : input.signIn === "browser"
                ? "oauth"
                : "none"
            : (existing?.auth ?? (entry?.signIn === "browser" ? "oauth" : "none"));
        if (auth === "oauth" && !input.origin) return { op, result: null };
        if (op === "add" || entry) {
          const url = op === "add" ? input.url : entry?.url;
          if (!url) throw new ORPCError("BAD_REQUEST");
          await mcp.addServerByAddress(hub.api, profile, {
            name,
            url,
            auth,
            ...(op === "add" && input.key ? { key: input.key } : {}),
          });
        }
        if (auth === "oauth" && input.origin) {
          const result = await signIn(hub, {
            bot,
            connection: name,
            owner: input.owner,
            origin: input.origin,
            added: !existing,
            ...(lifetime ? { lifetime } : {}),
          });
          return { op, result };
        }
        mcp.refreshServers(bot);
        return { op, result: { state: "connected" } };
      }
      case "status": {
        const status = await mcp.serverSignIns(hub).status(input.signInId, input.owner, bot);
        if (status.status === "waiting") return { op, result: { state: "waiting" } };
        if (status.status === "done") {
          mcp.refreshServers(bot);
          return { op, result: { state: "connected" } };
        }
        if (status.added && status.profile === profile && status.server)
          await mcp.removeServer(hub.api, profile, status.server).catch(() => undefined);
        return { op, result: { state: "failed", reason: status.reason } };
      }
      case "cancel": {
        const target = await mcp.serverSignIns(hub).cancel(input.signInId, input.owner, bot);
        if (target?.added) await mcp.removeServer(hub.api, profile, target.server);
        return { op, cancelled: target !== null };
      }
      case "finish": {
        const result = await mcp.serverSignIns(hub).deliver({
          id: input.signInId,
          bot,
          owner: input.owner,
          server: input.connection,
          state: input.state,
          ...(input.code ? { code: input.code } : {}),
          ...(input.error ? { error: input.error } : {}),
          ...(input.iss ? { iss: input.iss } : {}),
        });
        return { op, result };
      }
      case "enable":
        await mcp.setServerEnabled(hub.api, profile, input.connection, input.enabled);
        mcp.refreshServers(bot);
        return { op, enabled: input.enabled };
      case "remove":
        await mcp.removeServer(hub.api, profile, input.connection);
        mcp.refreshServers(bot);
        return { op, removed: true };
      case "tools": {
        const server = (await mcp.botServers(hub.api, profile)).find(
          (s) => s.name === input.connection,
        );
        if (!server) throw new ORPCError("NOT_FOUND");
        const { filter } = server;
        const { health, tools } = await inLine(hub, () => mcp.testServer(hub.api, profile, server));
        return {
          op,
          offer: {
            health,
            tools: tools.map((tool) => ({ ...tool, on: mcp.letsTool(filter, tool.name) })),
            later: filter === null || "exclude" in filter,
          },
        };
      }
      case "chooseTools": {
        const { connection: name, on, off, later } = input;
        if (on.some((tool) => off.includes(tool))) throw new ORPCError("BAD_REQUEST");
        const server = (await mcp.botServers(hub.api, profile)).find((s) => s.name === name);
        if (!server) throw new ORPCError("NOT_FOUND");
        const filter = mcp.toolFilter(server.filter, { on, off, later });
        await mcp.setServerTools(hub.api, profile, name, filter);
        mcp.refreshServers(bot);
        return { op, saved: true };
      }
      case "chatLimit": {
        const { connection: name, ...policy } = input;
        const server = (await mcp.botServers(hub.api, profile)).find((s) => s.name === name);
        // A connection that is gone holds no limit any more, so taking one off it is done.
        if (!server && policy.limit === 0) return { op, saved: true };
        if (!server) throw new ORPCError("NOT_FOUND");
        // What a plugin brings is the plugin's to set up.
        if (server.plugin) throw new ORPCError("BAD_REQUEST");
        await mcp.setChatLimit(hub.api, profile, name, policy);
        mcp.refreshServers(bot);
        return { op, saved: true };
      }
      case "operation": {
        const card = await connections
          .connectionStatus(bot, input.operationId)
          .catch((error: unknown) => {
            if (vault.gatewayErrorCode(error) !== null) return null;
            throw error;
          });
        if (card && card.id !== input.operationId) throw new ORPCError("CONFLICT");
        return { op, card };
      }
      case "respond": {
        const result = await connections.respondConnection(bot, input.operationId, {
          finish: input.answer.finish,
          targets: input.answer.targets.map((target) => ({
            name: target.name,
            approved: target.approved,
            ...(target.values ? { env: target.values } : {}),
          })),
        });
        return { op, settled: result.settled };
      }
    }
  } catch (error) {
    if (error instanceof ORPCError) throw error;
    if (error instanceof HermesApiError && error.status === 404) {
      if (op === "list") return { op, servers: null, waiting: 0 };
      throw new ORPCError("NOT_FOUND");
    }
    throw new ORPCError("BAD_GATEWAY");
  }
}
