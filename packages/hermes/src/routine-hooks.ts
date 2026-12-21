import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { z } from "zod";

import { HermesApiError } from "./api";
import type { HermesHub } from "./hub";
import { hermesProcessEnv } from "./install";
import { readGateway, startGateway } from "./messaging";
import { assertProfileName } from "./profile-name";

// A routine a webhook starts is Hermes's own feature: a webhook subscription bound to the Bot's
// profile that fires the routine's cron job (`cron_job`). Hermes checks the signature, limits each
// route to 30 calls a minute and drops repeats; the shared messaging gateway runs the listener and
// reads the subscription store (in the root home) on every request. Hermes 0.23.4 serves no gateway
// method for subscriptions, and its HTTP API cannot bind one to a profile or a job, so the CLI
// writes them and the HTTP API reads, toggles and removes them.

const run = promisify(execFile);

/**
 * The listener's port in Novogent's development block (5731 to 5740); an installation passes its own
 * (5835), and Hermes's own 8644 may be another Hermes's.
 */
export const LISTENER_PORT = 5735;
const HERMES_PORT = 8644;
const LOOPBACK = "127.0.0.1";
/** The store and the listener belong to the root home, which Hermes calls the default profile. */
const ROOT = "default";

/** How the sender signs a call; Hermes refuses every other header family on the route. */
export const SIGNERS = ["standard", "github", "gitlab", "linear"] as const;
export type Signer = (typeof SIGNERS)[number];
const TO_HERMES: Record<Signer, string> = {
  standard: "generic",
  github: "github",
  gitlab: "gitlab",
  linear: "linear",
};

/** A route name as Hermes accepts it in a URL. */
const HOOK_NAME = /^[a-z0-9][a-z0-9_-]{0,127}$/;
/** A job id that can be used in a webhook subscription and on the command line. */
export const JOB_ID = /^[a-z0-9]{1,64}$/;

/** The subscription name of a Bot's routine, unique across profiles, which share one store. */
export function hookName(profile: string, jobId: string): string {
  assertProfileName(profile);
  if (!JOB_ID.test(jobId)) throw new Error("Invalid routine id");
  const name = `${profile}-${jobId}`;
  if (!HOOK_NAME.test(name)) throw new Error("Invalid webhook name");
  return name;
}

const webhookConfigSchema = z
  .object({
    enabled: z.boolean().nullish(),
    host: z.string().nullish(),
    port: z.coerce.number().int().nullish(),
    extra: z
      .object({ host: z.string().nullish(), port: z.coerce.number().int().nullish() })
      .partial()
      .nullish(),
  })
  .partial();
const configSchema = z.object({
  platforms: z.object({ webhook: webhookConfigSchema.nullish() }).partial().nullish(),
});

/** Hermes's webhook listener as its config describes it. */
export interface Listener {
  enabled: boolean;
  /** Where this server reaches it. */
  host: string;
  port: number;
  /** Whether the config names a host and port; Hermes binds every interface on 8644 otherwise. */
  pinned: boolean;
}

export async function readListener(hub: HermesHub): Promise<Listener> {
  const config = await hub.api.request("GET", "/api/config", {
    profile: ROOT,
    schema: configSchema,
  });
  const webhook = config.platforms?.webhook ?? {};
  // A value under `extra` wins over the same key beside it, as in Hermes.
  const host = webhook.extra?.host ?? webhook.host ?? null;
  const port = webhook.extra?.port ?? webhook.port ?? null;
  return {
    enabled: webhook.enabled === true,
    host: !host || host === "0.0.0.0" || host === "::" ? LOOPBACK : host,
    port: port ?? HERMES_PORT,
    pinned: host !== null && port !== null,
  };
}

const healthSchema = z.object({ status: z.literal("ok"), platform: z.literal("webhook") });

/** Whether the listener answers its health check now. */
export async function listening(listener: Listener): Promise<boolean> {
  try {
    const response = await fetch(`http://${hostPart(listener.host)}:${listener.port}/health`, {
      signal: AbortSignal.timeout(2000),
    });
    return response.ok && healthSchema.safeParse(await response.json()).success;
  } catch {
    return false;
  }
}

/** An IPv6 literal goes in brackets in a URL. */
export const hostPart = (host: string) => (host.includes(":") ? `[${host}]` : host);

const enableSchema = z.object({
  restart_started: z.boolean().nullish(),
  restart_busy: z.boolean().nullish(),
});

/** What turning the listener on did: it answers, it is starting, or messaging must restart first. */
export type Opening = "listening" | "starting" | "waiting";

/**
 * Turns Hermes's webhook listener on for this machine only (127.0.0.1 at `port`, unless the company
 * set its own host and port) and has the messaging gateway start it. Hermes restarts the gateway only
 * when no Bot is in the middle of something; otherwise it starts on the next restart.
 */
export async function openListener(
  hub: HermesHub,
  profile: string,
  port: number = LISTENER_PORT,
): Promise<Opening> {
  assertProfileName(profile);
  let listener = await readListener(hub);
  if (listener.enabled && (await listening(listener))) return "listening";
  if (!listener.pinned) {
    await hub.api.request("PUT", "/api/config", {
      profile: ROOT,
      body: {
        config: { platforms: { webhook: { extra: { host: LOOPBACK, port } } } },
      },
      schema: z.object({ ok: z.literal(true) }),
    });
    listener = await readListener(hub);
  }
  if (!(await readGateway(hub, profile)).running) {
    await hub.api.request("PUT", "/api/config", {
      profile: ROOT,
      body: { config: { platforms: { webhook: { enabled: true } } } },
      schema: z.object({ ok: z.literal(true) }),
    });
    return (await startGateway(hub, profile)) ? "starting" : "waiting";
  }
  const result = await hub.api.request("POST", "/api/webhooks/enable", {
    profile: ROOT,
    schema: enableSchema,
  });
  return result.restart_started === true ? "starting" : "waiting";
}

const subscriptionSchema = z.object({
  name: z.string(),
  events: z.array(z.string()).nullish(),
  signature: z.string().nullish(),
  enabled: z.boolean().nullish(),
  created_at: z.string().nullish(),
});
const subscriptionsSchema = z.object({ subscriptions: z.array(subscriptionSchema) });

export interface RoutineHook {
  /** The route's name: the last part of its address. */
  name: string;
  on: boolean;
  signer: Signer;
  events: string[];
}

const signerOf = (signature: string | null | undefined): Signer =>
  SIGNERS.find((signer) => TO_HERMES[signer] === signature) ?? "standard";

/** The webhook of a Bot's routine, or null when it has none. */
export async function readHook(
  hub: HermesHub,
  profile: string,
  jobId: string,
): Promise<RoutineHook | null> {
  const name = hookName(profile, jobId);
  const { subscriptions } = await hub.api.request("GET", "/api/webhooks", {
    profile: ROOT,
    schema: subscriptionsSchema,
  });
  const row = subscriptions.find((subscription) => subscription.name === name);
  if (!row) return null;
  return {
    name,
    on: row.enabled !== false,
    signer: signerOf(row.signature),
    events: row.events ?? [],
  };
}

export interface HookFields {
  signer: Signer;
  /** Event types to accept (GitHub's `X-GitHub-Event`, or `event_type` in the body); empty takes every one. */
  events: readonly string[];
  /** A new secret; omitted keeps the one the route has. */
  secret?: string;
}

/**
 * Creates or changes the routine's webhook. Hermes checks the job exists in the Bot's profile; the
 * prompt template stays empty, so the run receives the call's body (up to 4000 characters) as its
 * context beside the routine's own instructions.
 */
export async function saveHook(
  hub: HermesHub,
  profile: string,
  jobId: string,
  fields: HookFields,
): Promise<void> {
  const name = hookName(profile, jobId);
  const args = [
    "webhook",
    "subscribe",
    name,
    "--route-profile",
    profile,
    "--cron-job",
    jobId,
    "--signature",
    TO_HERMES[fields.signer],
    "--description",
    `Starts routine ${jobId} of ${profile} (Novogent)`,
    ...(fields.events.length ? ["--events", fields.events.join(",")] : []),
    ...(fields.secret ? ["--secret", fields.secret] : []),
  ];
  let stdout: string;
  try {
    ({ stdout } = await run(hub.install.bin, args, {
      env: hermesProcessEnv(hub.install),
      timeout: 60_000,
      maxBuffer: 1 << 20,
    }));
  } catch (error) {
    // The child's error names the whole command line, secret included: only its output goes on.
    const output = error instanceof Error && "stdout" in error ? String(error.stdout) : "";
    throw new HookRefused(refusalIn(output) ?? "hermes webhook subscribe failed");
  }
  const refusal = refusalIn(stdout);
  if (refusal) throw new HookRefused(refusal);
}

/** The CLI's own refusal line, which never carries the secret. */
const refusalIn = (output: string) => /^Error: (.+)$/m.exec(output)?.[1] ?? null;

/** Hermes refused the subscription, for instance because the routine is gone. */
export class HookRefused extends Error {
  override name = "HookRefused";
}

export async function setHookOn(
  hub: HermesHub,
  profile: string,
  jobId: string,
  on: boolean,
): Promise<void> {
  await hub.api.request("PUT", `/api/webhooks/${hookName(profile, jobId)}/enabled`, {
    profile: ROOT,
    body: { enabled: on },
    schema: z.object({ ok: z.literal(true) }),
  });
}

/** Removes the routine's webhook; one that is already gone counts as removed. */
export async function removeHook(hub: HermesHub, profile: string, jobId: string): Promise<void> {
  try {
    await hub.api.request("DELETE", `/api/webhooks/${hookName(profile, jobId)}`, {
      profile: ROOT,
      schema: z.object({ ok: z.literal(true) }),
    });
  } catch (error) {
    if (!(error instanceof HermesApiError && error.status === 404)) throw error;
  }
}
