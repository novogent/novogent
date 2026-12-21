import { randomBytes } from "node:crypto";

import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";
import type { BotConnection } from "./connection";
import type { HermesHub } from "./hub";

// A Bot's connections are Hermes MCP servers, kept per profile in its config.yaml. Hermes keeps no
// list of servers to offer since 1.0.0; every server is added by its address. Paths and shapes:
// `hermes_cli/web_routers/mcp.py` at the installed version.

const serverSchema = z.object({
  name: z.string(),
  url: z.string().nullish(),
  auth: z.string().nullish(),
  enabled: z.boolean(),
  source: z.string().nullish(),
  plugin: z.string().nullish(),
});
const serversSchema = z.object({ servers: z.array(serverSchema) });

const testSchema = z.object({
  ok: z.boolean(),
  error: z.string().nullish(),
  tools: z.array(z.object({ name: z.string(), description: z.string().nullish() })).nullish(),
});

const flowSchema = z.object({
  flow_id: z.string(),
  status: z.enum(["starting", "authorization_required", "approved", "error"]),
  authorization_url: z.string().nullish(),
  error: z.string().nullish(),
});

const okSchema = z.object({ ok: z.boolean() }).loose();

/** An MCP server one Bot has: one of its connections. */
export interface BotServer {
  name: string;
  url: string | null;
  auth: "oauth" | "header" | "none";
  enabled: boolean;
  /** A plugin brought it; the person cannot change or remove it. */
  plugin: string | null;
}

/** How a test connection went; Hermes's own error text stays on the server. */
export type ServerHealth = "ok" | "signin" | "down";

/** Why a sign-in did not finish, in categories the interface can say in the person's language. */
export type SignInFailure = "not_allowed" | "insecure_return" | "expired" | "rejected" | "failed";

export async function botServers(
  api: Pick<HermesApi, "request">,
  profile: string,
): Promise<BotServer[]> {
  const { servers } = await api.request("GET", "/api/mcp/servers", {
    profile,
    schema: serversSchema,
  });
  return servers.map((server) => ({
    name: server.name,
    url: server.url ?? null,
    auth: server.auth === "oauth" ? "oauth" : server.auth === "header" ? "header" : "none",
    enabled: server.enabled,
    plugin: server.source === "plugin" ? (server.plugin ?? "plugin") : null,
  }));
}

/** Adds a server by its address; a key, when given, is kept in the profile's `.env` only. */
export async function addServerByAddress(
  api: HermesApi,
  profile: string,
  server: { name: string; url: string; auth: "none" | "header" | "oauth"; key?: string },
): Promise<void> {
  await api.request("POST", "/api/mcp/servers", {
    profile,
    body: {
      name: server.name,
      url: server.url,
      auth: server.auth,
      ...(server.auth === "header" && server.key ? { bearer_token: server.key } : {}),
      profile,
    },
    schema: serverSchema.extend({ name: z.literal(server.name) }),
  });
}

export async function setServerEnabled(
  api: Pick<HermesApi, "request">,
  profile: string,
  name: string,
  enabled: boolean,
): Promise<void> {
  await api.request("PUT", `/api/mcp/servers/${encodeURIComponent(name)}/enabled`, {
    profile,
    body: { enabled, profile },
    schema: okSchema,
  });
}

/** Removes a server from a Bot. Hermes keeps its sign-in on disk, so adding it back is quick. */
export async function removeServer(api: HermesApi, profile: string, name: string): Promise<void> {
  try {
    await api.request("DELETE", `/api/mcp/servers/${encodeURIComponent(name)}`, {
      profile,
      schema: okSchema,
    });
  } catch (error) {
    if (!(error instanceof HermesApiError && error.status === 404)) throw error;
  }
}

/** Hermes connects to the server for real; several at once stumble, so callers test one at a time. */
export async function testServer(
  api: HermesApi,
  profile: string,
  server: Pick<BotServer, "name" | "auth">,
): Promise<{ health: ServerHealth; tools: string[] }> {
  const result = await api.request(
    "POST",
    `/api/mcp/servers/${encodeURIComponent(server.name)}/test`,
    {
      profile,
      schema: testSchema,
      timeoutMs: 60_000,
    },
  );
  if (result.ok) return { health: "ok", tools: (result.tools ?? []).map((tool) => tool.name) };
  const signIn = /oauth|token|authori[sz]|regist|redirect|401|403/i.test(result.error ?? "");
  return { health: server.auth === "oauth" && signIn ? "signin" : "down", tools: [] };
}

// Discovery can block on an unreachable server. Only a pass that starts after a save
// can see that change, so concurrent edits share the next pass on this binding.
const reloads = new WeakMap<BotConnection, { running: Promise<void>; next?: Promise<void> }>();

function reloadServers(bot: BotConnection): Promise<void> {
  const active = reloads.get(bot);
  if (active) {
    const run = () => reloadServers(bot);
    return (active.next ??= active.running.then(run, run));
  }
  const running = bot
    .call("reload.mcp", { confirm: true }, z.unknown())
    .then(() => undefined)
    .finally(() => {
      reloads.delete(bot);
    });
  reloads.set(bot, { running });
  return running;
}

/** A saved change survives failed discovery. Live chats can pick it up at their next start. */
export function refreshServers(bot: BotConnection): void {
  void reloadServers(bot).catch(() => undefined);
}

/**
 * Connects one of the Bot's servers again so it reads its key anew. Hermes keeps a live server's
 * connection when only a key changes, through a reload and a new turn alike; a server turned off
 * and on again connects afresh. A server the person turned off stays off.
 */
export async function reconnectServer(
  api: Pick<HermesApi, "request">,
  bot: BotConnection,
  profile: string,
  name: string,
): Promise<void> {
  const server = (await botServers(api, profile)).find((each) => each.name === name);
  if (!server?.enabled) return;
  await setServerEnabled(api, profile, name, false);
  try {
    await reloadServers(bot);
  } finally {
    await setServerEnabled(api, profile, name, true);
  }
  await reloadServers(bot);
}

/** Reads Hermes's reason for a failed sign-in into a category; the text itself is never returned. */
export function signInFailure(raw: string): SignInFailure {
  if (/pre-approved|manually-registered|registration \(40[13]\)|not allowed/i.test(raw)) {
    return "not_allowed";
  }
  if (/https|redirect.?uri|redirect url/i.test(raw)) return "insecure_return";
  if (/expired|timed? ?out|not found/i.test(raw)) return "expired";
  if (/denied|access_denied|cancel/i.test(raw)) return "rejected";
  return "failed";
}

/** A sign-in that Novogent started for one person, held until its browser leg comes back. */
interface PendingSignIn {
  id: string;
  flowId: string;
  /** The OAuth `state` in the authorization URL; the return must carry it back. */
  state: string;
  bot: BotConnection;
  server: string;
  /** Who started it: only that person's return is forwarded to Hermes. */
  owner: string;
  /** The server was added for this sign-in, so a sign-in that does not finish takes it away again. */
  added: boolean;
  createdAt: number;
  consumed: boolean;
  lifetime?: AbortSignal;
}

/** Where a sign-in belongs, for the caller's clean-up and reload. */
export interface SignInTarget {
  profile: string;
  server: string;
  added: boolean;
}

export type SignInStatus =
  | { status: "waiting" }
  | ({ status: "done" } & SignInTarget)
  | ({ status: "failed"; reason: SignInFailure } & Partial<SignInTarget>);

export type SignInReturn = "received" | "expired" | "used" | "refused" | "failed";

// Hermes drops a dashboard flow after 15 minutes; holding one longer only answers "expired" later.
export const SIGN_IN_TTL_MS = 15 * 60_000;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Server sign-ins through Hermes's dashboard OAuth flow, with the browser's return routed through
 * Novogent: Hermes's own callback address is a loopback port no browser can reach, so the server's
 * `oauth.redirect_uri` (Hermes's proxy callback) points at Novogent's return page, and the signed-in
 * person who started the sign-in forwards it. A return whose `state` and person do not match a
 * pending sign-in reaches nothing, so the return path is never an open proxy to Hermes.
 */
export class ServerSignIns {
  private readonly pending = new Map<string, PendingSignIn>();
  private readonly tracked = new WeakSet<AbortSignal>();

  constructor(private readonly hub: HermesHub) {}

  /**
   * Points the server's sign-in back at `returnUrl` and starts it. Returns the address the person
   * opens, or the sign-in that already holds (an earlier authorization still works).
   */
  async start(input: {
    bot: BotConnection;
    server: string;
    owner: string;
    returnUrl: string;
    added: boolean;
    lifetime?: AbortSignal;
  }): Promise<{ id: string; url: string } | { id: null; done: true }> {
    this.prune();
    for (const [id, entry] of this.pending) {
      if (entry.bot === input.bot && entry.server === input.server) {
        this.pending.delete(id);
        await this.cancelFlow(entry.flowId);
      }
    }
    if (!this.hub.isCurrent(input.bot)) throw new ServerSignInError("expired");
    await this.hub.api.request("PUT", "/api/config", {
      profile: input.bot.profile,
      body: {
        config: { mcp_servers: { [input.server]: { oauth: { redirect_uri: input.returnUrl } } } },
        profile: input.bot.profile,
      },
      schema: okSchema,
    });
    input.lifetime?.throwIfAborted();
    const flow = await this.startFlow(input.bot, input.server);
    if (!this.hub.isCurrent(input.bot) || input.lifetime?.aborted) {
      await this.cancelFlow(flow.flow_id);
      throw new ServerSignInError("expired");
    }
    if (flow.status === "approved") return { id: null, done: true };
    if (flow.status === "error" || !flow.authorization_url) {
      throw new ServerSignInError(signInFailure(flow.error ?? ""));
    }
    const state = new URL(flow.authorization_url).searchParams.get("state");
    if (!state) throw new ServerSignInError("failed");
    const id = randomBytes(18).toString("base64url");
    this.pending.set(id, {
      id,
      flowId: flow.flow_id,
      state,
      bot: input.bot,
      server: input.server,
      owner: input.owner,
      added: input.added,
      createdAt: Date.now(),
      consumed: false,
      ...(input.lifetime ? { lifetime: input.lifetime } : {}),
    });
    const lifetime = input.lifetime;
    if (lifetime && !this.tracked.has(lifetime)) {
      this.tracked.add(lifetime);
      lifetime.addEventListener(
        "abort",
        () => {
          for (const entry of this.pending.values()) {
            if (entry.lifetime !== lifetime) continue;
            this.pending.delete(entry.id);
            void this.cancelFlow(entry.flowId);
          }
        },
        { once: true },
      );
    }
    return { id, url: flow.authorization_url };
  }

  /** How a sign-in this person started is going. */
  async status(id: string, owner: string, bot: BotConnection): Promise<SignInStatus> {
    this.prune();
    const entry = this.pending.get(id);
    if (!entry || entry.owner !== owner || entry.bot !== bot)
      return { status: "failed", reason: "expired" };
    let flow: z.infer<typeof flowSchema>;
    try {
      flow = await this.hub.api.request(
        "GET",
        `/api/mcp/oauth/flows/${encodeURIComponent(entry.flowId)}`,
        { schema: flowSchema },
      );
    } catch (error) {
      if (!this.hub.isCurrent(bot) || this.pending.get(id) !== entry)
        return { status: "failed", reason: "expired" };
      if (error instanceof HermesApiError && error.status === 404) {
        this.pending.delete(id);
        return { status: "failed", reason: "expired", ...target(entry) };
      }
      throw error;
    }
    if (!this.hub.isCurrent(bot) || this.pending.get(id) !== entry)
      return { status: "failed", reason: "expired" };
    if (flow.status === "approved") {
      this.pending.delete(id);
      return { status: "done", ...target(entry) };
    }
    if (flow.status === "error") {
      this.pending.delete(id);
      return { status: "failed", reason: signInFailure(flow.error ?? ""), ...target(entry) };
    }
    return { status: "waiting" };
  }

  /** Stops a sign-in this person started; returns where it belonged, or null when none was open. */
  async cancel(id: string, owner: string, bot: BotConnection): Promise<SignInTarget | null> {
    this.prune();
    const entry = this.pending.get(id);
    if (!entry || entry.owner !== owner || entry.bot !== bot) return null;
    this.pending.delete(id);
    await this.cancelFlow(entry.flowId);
    return this.hub.isCurrent(bot) ? target(entry) : null;
  }

  /** How many sign-ins are waiting on the person for this Bot. */
  waiting(bot: BotConnection): number {
    this.prune();
    return [...this.pending.values()].filter((entry) => entry.bot === bot).length;
  }

  /**
   * Hands the browser's return to Hermes when it belongs to a sign-in `owner` started for `server`.
   * Only `code`, `state`, `error` and `iss` travel; anything else on the address is dropped.
   */
  async deliver(input: {
    id: string;
    bot: BotConnection;
    server: string;
    owner: string;
    state: string;
    code?: string;
    error?: string;
    iss?: string;
  }): Promise<SignInReturn> {
    this.prune();
    const entry = this.pending.get(input.id);
    if (!entry || entry.state !== input.state || entry.server !== input.server) return "expired";
    if (entry.owner !== input.owner || entry.bot !== input.bot) return "refused";
    if (entry.consumed) return "used";
    entry.consumed = true;
    try {
      await this.hub.api.fetch(
        "GET",
        `/api/mcp/oauth/callback/${encodeURIComponent(input.server)}`,
        {
          query: { code: input.code, state: input.state, error: input.error, iss: input.iss },
        },
      );
      return "received";
    } catch (error) {
      if (!(error instanceof HermesApiError)) throw error;
      if (error.status === 404) return "expired";
      if (error.status === 409) return "used";
      return "failed";
    }
  }

  private async startFlow(bot: BotConnection, server: string): Promise<z.infer<typeof flowSchema>> {
    // A sign-in just cancelled holds Hermes's place for this server for a moment.
    for (let attempt = 0; ; attempt += 1) {
      if (!this.hub.isCurrent(bot)) throw new ServerSignInError("expired");
      try {
        return await this.hub.api.request(
          "POST",
          `/api/mcp/servers/${encodeURIComponent(server)}/auth`,
          {
            profile: bot.profile,
            schema: flowSchema,
            timeoutMs: 45_000,
          },
        );
      } catch (error) {
        const busy = error instanceof HermesApiError && error.status === 409 && !error.managed;
        if (!busy || attempt >= 4) throw error;
        await wait(1200);
      }
    }
  }

  private async cancelFlow(flowId: string): Promise<void> {
    await this.hub.api
      .request("DELETE", `/api/mcp/oauth/flows/${encodeURIComponent(flowId)}`, {
        schema: z.unknown(),
      })
      .catch(() => undefined);
  }

  private prune(): void {
    const cutoff = Date.now() - SIGN_IN_TTL_MS;
    for (const [id, entry] of this.pending) {
      if (entry.createdAt < cutoff || !this.hub.isCurrent(entry.bot)) this.pending.delete(id);
    }
  }
}

const target = (entry: PendingSignIn): SignInTarget => ({
  profile: entry.bot.profile,
  server: entry.server,
  added: entry.added,
});

/** A sign-in Hermes could not start, with the reason in the interface's categories. */
export class ServerSignInError extends Error {
  override name = "ServerSignInError";
  constructor(readonly reason: SignInFailure) {
    super(`MCP server sign-in failed: ${reason}`);
  }
}

const signIns = new WeakMap<HermesHub, ServerSignIns>();

/** The sign-ins in flight on this server's Hermes API host. */
export function serverSignIns(hub: HermesHub): ServerSignIns {
  let registry = signIns.get(hub);
  if (!registry) {
    registry = new ServerSignIns(hub);
    signIns.set(hub, registry);
  }
  return registry;
}
