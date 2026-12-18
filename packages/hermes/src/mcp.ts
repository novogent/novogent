import { randomBytes } from "node:crypto";

import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";
import type { BotConnection } from "./connection";

// A Bot's apps are Hermes MCP servers, kept per profile in its config.yaml. Hermes keeps no list of
// apps to offer since 1.0.0; every app is added by its address. Paths and shapes:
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

/** An app one Bot has. */
export interface BotApp {
  name: string;
  url: string | null;
  auth: "oauth" | "header" | "none";
  enabled: boolean;
  /** A plugin brought it; the person cannot change or remove it. */
  plugin: string | null;
}

/** How a test connection went; Hermes's own error text stays on the server. */
export type AppHealth = "ok" | "signin" | "down";

/** Why a sign-in did not finish, in categories the interface can say in the person's language. */
export type SignInFailure = "not_allowed" | "insecure_return" | "expired" | "rejected" | "failed";

export async function botApps(api: Pick<HermesApi, "request">, profile: string): Promise<BotApp[]> {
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

/** Adds an app by its address; a key, when given, is kept in the profile's `.env` only. */
export async function addAppByAddress(
  api: HermesApi,
  profile: string,
  app: { name: string; url: string; auth: "none" | "header" | "oauth"; key?: string },
): Promise<void> {
  await api.request("POST", "/api/mcp/servers", {
    profile,
    body: {
      name: app.name,
      url: app.url,
      auth: app.auth,
      ...(app.auth === "header" && app.key ? { bearer_token: app.key } : {}),
      profile,
    },
    schema: z.unknown(),
  });
}

export async function setAppEnabled(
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

/** Removes an app from a Bot. Hermes keeps its sign-in on disk, so adding it back is quick. */
export async function removeApp(api: HermesApi, profile: string, name: string): Promise<void> {
  try {
    await api.request("DELETE", `/api/mcp/servers/${encodeURIComponent(name)}`, {
      profile,
      schema: okSchema,
    });
  } catch (error) {
    if (!(error instanceof HermesApiError && error.status === 404)) throw error;
  }
}

/** Hermes connects to the app for real; several at once stumble, so callers test one at a time. */
export async function testApp(
  api: HermesApi,
  profile: string,
  app: Pick<BotApp, "name" | "auth">,
): Promise<{ health: AppHealth; tools: string[] }> {
  const result = await api.request(
    "POST",
    `/api/mcp/servers/${encodeURIComponent(app.name)}/test`,
    {
      profile,
      schema: testSchema,
      timeoutMs: 60_000,
    },
  );
  if (result.ok) return { health: "ok", tools: (result.tools ?? []).map((tool) => tool.name) };
  const signIn = /oauth|token|authori[sz]|regist|redirect|401|403/i.test(result.error ?? "");
  return { health: app.auth === "oauth" && signIn ? "signin" : "down", tools: [] };
}

/** Lets running chats of this Bot pick up an app change now instead of on their next start. */
export async function reloadApps(bot: BotConnection): Promise<void> {
  await bot.call("reload.mcp", { confirm: true }, z.unknown());
}

/**
 * Connects one of the Bot's apps again so it reads its key anew. Hermes keeps a live app's
 * connection when only a key changes, through a reload and a new turn alike; an app turned off and
 * on again connects afresh. An app the person turned off stays off.
 */
export async function reconnectApp(
  api: Pick<HermesApi, "request">,
  bot: BotConnection,
  profile: string,
  name: string,
): Promise<void> {
  const app = (await botApps(api, profile)).find((each) => each.name === name);
  if (!app?.enabled) return;
  await setAppEnabled(api, profile, name, false);
  try {
    await reloadApps(bot);
  } finally {
    await setAppEnabled(api, profile, name, true);
  }
  await reloadApps(bot);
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
  profile: string;
  app: string;
  /** Who started it: only that person's return is forwarded to Hermes. */
  owner: string;
  /** The app was added for this sign-in, so a sign-in that does not finish takes it away again. */
  added: boolean;
  createdAt: number;
}

/** Where a sign-in belongs, for the caller's clean-up and reload. */
export interface SignInTarget {
  profile: string;
  app: string;
  added: boolean;
}

export type SignInStatus =
  | { status: "waiting" }
  | ({ status: "done" } & SignInTarget)
  | ({ status: "failed"; reason: SignInFailure } & Partial<SignInTarget>);

export type SignInReturn = "received" | "expired" | "used" | "refused" | "failed";

// Hermes drops a dashboard flow after 15 minutes; holding one longer only answers "expired" later.
const SIGN_IN_TTL_MS = 15 * 60_000;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * App sign-ins through Hermes's dashboard OAuth flow, with the browser's return routed through
 * Novogent: Hermes's own callback address is a loopback port no browser can reach, so the app's
 * `oauth.redirect_uri` (Hermes's proxy callback) points at Novogent's return page, and the signed-in
 * person who started the sign-in forwards it. A return whose `state` and person do not match a
 * pending sign-in reaches nothing, so the return path is never an open proxy to Hermes.
 */
export class AppSignIns {
  private readonly pending = new Map<string, PendingSignIn>();

  constructor(private readonly api: HermesApi) {}

  /**
   * Points the app's sign-in back at `returnUrl` and starts it. Returns the address the person
   * opens, or the sign-in that already holds (an earlier authorization still works).
   */
  async start(input: {
    profile: string;
    app: string;
    owner: string;
    returnUrl: string;
    added: boolean;
  }): Promise<{ id: string; url: string } | { id: null; done: true }> {
    this.prune();
    for (const [id, entry] of this.pending) {
      if (entry.profile === input.profile && entry.app === input.app) {
        this.pending.delete(id);
        await this.cancelFlow(entry.flowId);
      }
    }
    await this.api.request("PUT", "/api/config", {
      profile: input.profile,
      body: {
        config: { mcp_servers: { [input.app]: { oauth: { redirect_uri: input.returnUrl } } } },
        profile: input.profile,
      },
      schema: okSchema,
    });
    const flow = await this.startFlow(input.profile, input.app);
    if (flow.status === "approved") return { id: null, done: true };
    if (flow.status === "error" || !flow.authorization_url) {
      throw new AppSignInError(signInFailure(flow.error ?? ""));
    }
    const state = new URL(flow.authorization_url).searchParams.get("state");
    if (!state) throw new AppSignInError("failed");
    const id = randomBytes(18).toString("base64url");
    this.pending.set(id, {
      id,
      flowId: flow.flow_id,
      state,
      profile: input.profile,
      app: input.app,
      owner: input.owner,
      added: input.added,
      createdAt: Date.now(),
    });
    return { id, url: flow.authorization_url };
  }

  /** How a sign-in this person started is going. */
  async status(id: string, owner: string): Promise<SignInStatus> {
    const entry = this.pending.get(id);
    if (!entry || entry.owner !== owner) return { status: "failed", reason: "expired" };
    let flow: z.infer<typeof flowSchema>;
    try {
      flow = await this.api.request(
        "GET",
        `/api/mcp/oauth/flows/${encodeURIComponent(entry.flowId)}`,
        { schema: flowSchema },
      );
    } catch (error) {
      if (error instanceof HermesApiError && error.status === 404) {
        this.pending.delete(id);
        return { status: "failed", reason: "expired", ...target(entry) };
      }
      throw error;
    }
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
  async cancel(id: string, owner: string): Promise<SignInTarget | null> {
    const entry = this.pending.get(id);
    if (!entry || entry.owner !== owner) return null;
    this.pending.delete(id);
    await this.cancelFlow(entry.flowId);
    return target(entry);
  }

  /** How many sign-ins are waiting on the person for this Bot. */
  waiting(profile: string): number {
    this.prune();
    return [...this.pending.values()].filter((entry) => entry.profile === profile).length;
  }

  /**
   * Hands the browser's return to Hermes when it belongs to a sign-in `owner` started for `app`.
   * Only `code`, `state`, `error` and `iss` travel; anything else on the address is dropped.
   */
  async deliver(input: {
    app: string;
    owner: string;
    state: string;
    code?: string;
    error?: string;
    iss?: string;
  }): Promise<SignInReturn> {
    this.prune();
    const entry = [...this.pending.values()].find(
      (candidate) => candidate.state === input.state && candidate.app === input.app,
    );
    if (!entry) return "expired";
    if (entry.owner !== input.owner) return "refused";
    try {
      await this.api.fetch("GET", `/api/mcp/oauth/callback/${encodeURIComponent(input.app)}`, {
        query: { code: input.code, state: input.state, error: input.error, iss: input.iss },
      });
      return "received";
    } catch (error) {
      if (!(error instanceof HermesApiError)) throw error;
      if (error.status === 404) return "expired";
      if (error.status === 409) return "used";
      return "failed";
    }
  }

  private async startFlow(profile: string, app: string): Promise<z.infer<typeof flowSchema>> {
    // A sign-in just cancelled holds Hermes's place for this app for a moment.
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await this.api.request("POST", `/api/mcp/servers/${encodeURIComponent(app)}/auth`, {
          profile,
          schema: flowSchema,
          timeoutMs: 45_000,
        });
      } catch (error) {
        const busy = error instanceof HermesApiError && error.status === 409 && !error.managed;
        if (!busy || attempt >= 4) throw error;
        await wait(1200);
      }
    }
  }

  private async cancelFlow(flowId: string): Promise<void> {
    await this.api
      .request("DELETE", `/api/mcp/oauth/flows/${encodeURIComponent(flowId)}`, {
        schema: z.unknown(),
      })
      .catch(() => undefined);
  }

  private prune(): void {
    const cutoff = Date.now() - SIGN_IN_TTL_MS;
    for (const [id, entry] of this.pending) {
      if (entry.createdAt < cutoff) this.pending.delete(id);
    }
  }
}

const target = (entry: PendingSignIn): SignInTarget => ({
  profile: entry.profile,
  app: entry.app,
  added: entry.added,
});

/** A sign-in Hermes could not start, with the reason in the interface's categories. */
export class AppSignInError extends Error {
  override name = "AppSignInError";
  constructor(readonly reason: SignInFailure) {
    super(`App sign-in failed: ${reason}`);
  }
}

const signIns = new WeakMap<HermesApi, AppSignIns>();

/** The sign-ins in flight on this server's Hermes API host. */
export function appSignIns(api: HermesApi): AppSignIns {
  let registry = signIns.get(api);
  if (!registry) {
    registry = new AppSignIns(api);
    signIns.set(api, registry);
  }
  return registry;
}
