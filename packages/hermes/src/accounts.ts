import { z } from "zod";

import { HermesApiError } from "./api";
import type { HermesHub } from "./hub";
import { assignModel, type ModelWarning } from "./model-warnings";
import { assertProfileName } from "./profile-name";
import { setToolsetEnabled } from "./toolsets";

// The model accounts every Bot thinks with, through the company Hermes's HTTP API: sign-ins
// (`/api/providers/oauth`), API keys (`/api/env`), model servers (`/api/providers/custom-endpoints`)
// and the main Bot's model (`/api/model/*`). Calls without `?profile=` act on the default profile,
// the main Bot; Hermes copies its keys and model servers only into Bots created later and shares
// its sign-ins with every Bot (user-guide/profiles.md, "profile create"), so a key or model server
// is written to every Bot's own store here, or the Bots already at work would never see it.

const usageWindowSchema = z.object({
  label: z.string().nullish(),
  used_percent: z.number().nullish(),
  resets_at: z.string().nullish(),
  scope: z.string().nullish(),
});
export type HermesUsageWindow = z.infer<typeof usageWindowSchema>;

/**
 * A provider row's plan usage, from Hermes's own cache (hermes_cli/inventory.py `_apply_usage`):
 * `windows` for one account, `accounts` (one row per account) once its pool holds several.
 */
const usageSchema = z.object({
  windows: z.array(usageWindowSchema).nullish(),
  accounts: z
    .array(
      z.object({
        label: z.string().nullish(),
        state: z.string().nullish(),
        windows: z.array(usageWindowSchema).nullish(),
        resets_at: z.string().nullish(),
      }),
    )
    .nullish(),
  /** The last good reading of one account after a refresh failed, sent apart from live windows. */
  last_known: z.object({ windows: z.array(usageWindowSchema), as_of: z.string() }).nullish(),
});
export type HermesUsage = z.infer<typeof usageSchema>;

/** Set while a provider's credentials are rate limited (`_apply_limits`). */
export const limitSchema = z.object({
  scope: z.string(),
  resets_at: z.string().nullish(),
  models: z.record(z.string(), z.string()).nullish(),
});
export type HermesLimit = z.infer<typeof limitSchema>;

const optionRowSchema = z.object({
  slug: z.string(),
  name: z.string(),
  is_current: z.boolean().nullish(),
  is_user_defined: z.boolean().nullish(),
  authenticated: z.boolean().nullish(),
  models: z.array(z.string()),
  aliases: z.array(z.string()).nullish(),
  api_url: z.string().nullish(),
  usage: usageSchema.nullish(),
  limit: limitSchema.nullish(),
  /**
   * A plan sign-in that expired: Hermes keeps the row, with no models, until someone signs in
   * again (hermes_cli/model_switch_providers.py `offer_reauth`).
   */
  reauth_required: z.boolean().nullish(),
  /** The account whose sign-in expired, when Hermes knows it. */
  reauth_email: z.string().nullish(),
});
export type HermesModelProvider = z.infer<typeof optionRowSchema>;

const modelOptionsSchema = z.object({
  model: z.string().nullish(),
  provider: z.string().nullish(),
  providers: z.array(optionRowSchema),
});
export type HermesModelOptions = z.infer<typeof modelOptionsSchema>;

/**
 * An account Hermes can sign in to: `flow` is `device_code` (a code typed on the provider's page),
 * `pkce` (the provider's sign-in page, then back) or `external` (only outside Hermes's API).
 */
const oauthProviderSchema = z.object({
  id: z.string(),
  name: z.string(),
  flow: z.string(),
  /** The command that signs in on the server's terminal, for an `external` account. */
  cli_command: z.string().nullish(),
  docs_url: z.string().nullish(),
  disconnectable: z.boolean().nullish(),
  status: z.object({ logged_in: z.boolean().nullish() }),
});
export type HermesSignInProvider = z.infer<typeof oauthProviderSchema>;

const oauthListSchema = z.object({ providers: z.array(oauthProviderSchema) });

const envRowSchema = z.object({
  is_set: z.boolean(),
  redacted_value: z.string().nullish(),
  url: z.string().nullish(),
  category: z.string().nullish(),
  is_password: z.boolean().nullish(),
  provider: z.string().nullish(),
  provider_label: z.string().nullish(),
  provider_primary: z.boolean().nullish(),
});
export type HermesEnvRow = z.infer<typeof envRowSchema>;

const envListSchema = z.record(z.string(), envRowSchema);

const endpointSchema = z.object({
  id: z.string(),
  name: z.string(),
  base_url: z.string(),
  model: z.string().nullish(),
  models: z.array(z.string()).nullish(),
  has_api_key: z.boolean().nullish(),
});
export type HermesEndpoint = z.infer<typeof endpointSchema>;

const endpointListSchema = z.object({ endpoints: z.array(endpointSchema) });

/** Everything the accounts screens read, fetched together so one answer is consistent. */
export interface HermesAccounts {
  options: HermesModelOptions;
  signIns: HermesSignInProvider[];
  env: Record<string, HermesEnvRow>;
  endpoints: HermesEndpoint[];
}

/**
 * Asks Hermes for the services the company connected: a sign-in, a key, a model server or this
 * machine's models. Without it Hermes also lists logins it finds from other programs on the server,
 * such as a GitHub or Qwen command-line login (`explicit_only`, hermes_cli/inventory.py).
 */
export const CONNECTED_ONLY = { explicit_only: true } as const;

export async function readAccounts(hub: HermesHub): Promise<HermesAccounts> {
  const api = hub.api;
  const [options, oauth, env, custom] = await Promise.all([
    api.request("GET", "/api/model/options", { query: CONNECTED_ONLY, schema: modelOptionsSchema }),
    api.request("GET", "/api/providers/oauth", { schema: oauthListSchema }),
    api.request("GET", "/api/env", { schema: envListSchema }),
    api.request("GET", "/api/providers/custom-endpoints", { schema: endpointListSchema }),
  ]);
  return { options, signIns: oauth.providers, env, endpoints: custom.endpoints };
}

/**
 * The provider a Bot's own model runs on, with its plan usage from Hermes's cache, which this read
 * also asks Hermes to renew in the background; null when the Bot has none connected.
 */
export async function botProvider(
  hub: HermesHub,
  profile: string,
): Promise<HermesModelProvider | null> {
  assertProfileName(profile);
  const { providers } = await hub.api.request("GET", "/api/model/options", {
    profile,
    query: CONNECTED_ONLY,
    schema: modelOptionsSchema,
  });
  return providers.find((row) => row.is_current) ?? null;
}

/** What a Bot's own turns run on, and the services that step in when that one fails. */
export interface BotAccount {
  /** Empty while the Bot is set to none. */
  service: string;
  /** Other names Hermes has for the same service. */
  aliases: string[];
  name: string;
  model: string | null;
  signInExpired: boolean;
  backups: { service: string; model: string }[];
}

/** The account behind a Bot's own model, also one that is not connected any more. */
export async function botAccount(hub: HermesHub, profile: string): Promise<BotAccount> {
  assertProfileName(profile);
  const { model, provider, providers } = await hub.api.request("GET", "/api/model/options", {
    profile,
    query: CONNECTED_ONLY,
    schema: modelOptionsSchema,
  });
  const row = providers.find((each) => each.is_current);
  // Hermes leaves a service nobody connected out of the list, though the Bot may still be set to it.
  const service = row?.slug ?? (provider && provider !== "auto" ? provider : "");
  const { entries } = await readBackups(hub, profile);
  return {
    service,
    aliases: row?.aliases ?? [],
    name: serviceName(service, row?.name ?? service),
    model: model || null,
    signInExpired: row !== undefined && signInExpired(row),
    backups: entries
      .map((entry) => ({ service: entry.provider, model: entry.model }))
      .filter((entry) => entry.service !== service || entry.model !== model),
  };
}

/** Hermes's own runtime for models on this machine, as `/api/model/options` names it. */
export const LOCAL_RUNTIME_PROVIDER = "llamacpp";

/** Hermes's mixture-of-agents row: a way to combine models, not a service to connect. */
const MIXTURE_PROVIDER = "moa";

/** A provider whose plan sign-in expired: still connected, but usable only after a new sign-in. */
export const signInExpired = (row: Pick<HermesModelProvider, "reauth_required">): boolean =>
  row.reauth_required === true;

/**
 * The providers the company connected: signed in or keyed with at least one model, and those whose
 * sign-in expired, which Hermes lists with no models until someone signs in again.
 */
export function connectedProviders(options: HermesModelOptions): HermesModelProvider[] {
  return options.providers.filter(
    (p) =>
      p.slug !== MIXTURE_PROVIDER &&
      (signInExpired(p) || (p.authenticated !== false && p.models.length > 0)),
  );
}

/** How a connected provider was connected, which is also how it is disconnected. */
export type ServiceLink =
  | { kind: "account"; provider: string; removable: boolean }
  | { kind: "server"; endpoint: HermesEndpoint }
  | { kind: "key"; env: string; preview: string | null }
  | { kind: "local" }
  | { kind: "other" };

/** Finds how `row` came to be connected. A provider set up outside Hermes's API is `other`. */
export function linkOf(row: HermesModelProvider, accounts: HermesAccounts): ServiceLink {
  // An expired grant may read as signed out in Hermes's sign-in list; the row still names an account.
  const signIn = accounts.signIns.find(
    (s) => s.id === row.slug && (s.status.logged_in === true || signInExpired(row)),
  );
  if (signIn) {
    return { kind: "account", provider: signIn.id, removable: signIn.disconnectable !== false };
  }
  const endpoint = accounts.endpoints.find(
    (e) => e.id === row.slug || (row.aliases ?? []).includes(e.id),
  );
  if (endpoint) return { kind: "server", endpoint };
  const key = Object.entries(accounts.env).find(
    ([, v]) => v.is_set && v.category === "provider" && v.provider === row.slug,
  );
  if (key) return { kind: "key", env: key[0], preview: key[1].redacted_value ?? null };
  if (row.slug === LOCAL_RUNTIME_PROVIDER) return { kind: "local" };
  return { kind: "other" };
}

/** A provider that takes an API key: its primary key variable and where to get one. */
export interface KeyProvider {
  env: string;
  provider: string;
  label: string;
  keysUrl: string | null;
}

/** Every provider Hermes knows that is connected by pasting a key (`/api/env` provider rows). */
export function keyProviders(env: Record<string, HermesEnvRow>): KeyProvider[] {
  const seen = new Set<string>();
  const out: KeyProvider[] = [];
  for (const [name, row] of Object.entries(env)) {
    if (row.category !== "provider" || !row.is_password || !row.provider_primary) continue;
    if (!row.provider || seen.has(row.provider)) continue;
    seen.add(row.provider);
    out.push({
      env: name,
      provider: row.provider,
      label: row.provider_label || row.provider,
      keysUrl: row.url || null,
    });
  }
  return out;
}

// ── Sign-in with a device code ─────────────────────────────────────────────

const signInStartSchema = z.union([
  z.object({
    session_id: z.string(),
    flow: z.literal("pkce"),
    auth_url: z.string(),
    expires_in: z.number(),
    poll_interval: z.number(),
  }),
  z.object({
    session_id: z.string(),
    flow: z.literal("device_code").nullish(),
    user_code: z.string(),
    verification_url: z.string(),
    expires_in: z.number(),
    poll_interval: z.number(),
  }),
]);
export type HermesSignInStart = z.infer<typeof signInStartSchema>;

export const SIGN_IN_STATUSES = [
  "pending",
  "approved",
  "denied",
  "expired",
  "error",
  "cancelled",
] as const;

const signInPollSchema = z.object({ status: z.enum(SIGN_IN_STATUSES) });

/**
 * Starts a provider's sign-in, with a device code or the provider's sign-in page; Hermes saves the
 * login itself once it is approved.
 */
export function startSignIn(hub: HermesHub, provider: string): Promise<HermesSignInStart> {
  return hub.api.request("POST", `/api/providers/oauth/${encodeURIComponent(provider)}/start`, {
    schema: signInStartSchema,
  });
}

const signInSubmitSchema = z.object({
  ok: z.boolean(),
  status: z.string().nullish(),
});

/**
 * Hands Hermes the address the provider's sign-in page sent the person back to (or the bare code),
 * for a browser sign-in whose return address could not reach this server. False when refused.
 */
export async function submitSignIn(
  hub: HermesHub,
  provider: string,
  session: string,
  code: string,
): Promise<boolean> {
  try {
    const result = await hub.api.request(
      "POST",
      `/api/providers/oauth/${encodeURIComponent(provider)}/submit`,
      { body: { session_id: session, code }, schema: signInSubmitSchema },
    );
    return result.ok;
  } catch (error) {
    if (error instanceof HermesApiError && error.status < 500) return false;
    throw error;
  }
}

/** Signals the Hermes answer that means device-code sign-in is switched off for the account. */
export function isDeviceLoginDisabled(error: unknown): boolean {
  if (!(error instanceof HermesApiError)) return false;
  const detail = describe(error.detail);
  return /device[- ]code/i.test(detail) && /authori|enable/i.test(detail);
}

/**
 * Where a sign-in stands. Hermes holds the request open up to `waitSeconds` until the status
 * changes, so a client polls without a timer of its own. A session Hermes forgot is `expired`.
 */
export async function pollSignIn(
  hub: HermesHub,
  provider: string,
  session: string,
  waitSeconds: number,
): Promise<(typeof SIGN_IN_STATUSES)[number]> {
  try {
    const result = await hub.api.request(
      "GET",
      `/api/providers/oauth/${encodeURIComponent(provider)}/poll/${encodeURIComponent(session)}`,
      {
        query: { wait: waitSeconds },
        schema: signInPollSchema,
        timeoutMs: (waitSeconds + 10) * 1000,
      },
    );
    return result.status;
  } catch (error) {
    if (error instanceof HermesApiError && error.status === 404) return "expired";
    throw error;
  }
}

export async function cancelSignIn(hub: HermesHub, session: string): Promise<void> {
  await hub.api.request("DELETE", `/api/providers/oauth/sessions/${encodeURIComponent(session)}`, {
    schema: z.unknown(),
  });
}

export async function signOut(hub: HermesHub, provider: string): Promise<void> {
  await hub.api.request("DELETE", `/api/providers/oauth/${encodeURIComponent(provider)}`, {
    schema: z.unknown(),
  });
}

// ── API keys ───────────────────────────────────────────────────────────────

const validationSchema = z.object({
  ok: z.boolean(),
  reachable: z.boolean(),
  models: z.array(z.string()).nullish(),
  resolved_base_url: z.string().nullish(),
  message: z.string().nullish(),
});
export type HermesValidation = z.infer<typeof validationSchema>;

/**
 * Asks Hermes to try a key with its provider before it is saved. `reachable: false` means Hermes
 * could not check (no probe for that provider, or no network), not that the key is wrong.
 */
export function checkKey(hub: HermesHub, env: string, value: string): Promise<HermesValidation> {
  return hub.api.request("POST", "/api/providers/validate", {
    body: { key: env, value },
    schema: validationSchema,
  });
}

/** Every Bot but the main one, by profile name. */
async function otherBots(hub: HermesHub): Promise<string[]> {
  return (await hub.listBots()).map((row) => row.name).filter((name) => name !== "default");
}

/** A removal that finds nothing to remove has nothing left to do. */
function goneAlready(error: unknown): void {
  if (!(error instanceof HermesApiError && error.status === 404)) throw error;
}

/** Saves a service's key in every Bot's own credential store. The value is never logged. */
export async function saveKey(hub: HermesHub, env: string, value: string): Promise<void> {
  await hub.api.request("PUT", "/api/env", {
    body: { key: env, value, provider_setup: true },
    schema: z.unknown(),
  });
  await shareKey(hub, env, value, true);
}

/**
 * Writes a key into the other Bots' stores: into all of them with `replace`, else only into those
 * that hold no key under that name, so a Bot keeps the key it already thinks with.
 */
export async function shareKey(
  hub: HermesHub,
  env: string,
  value: string,
  replace: boolean,
): Promise<void> {
  await Promise.all(
    (await otherBots(hub)).map(async (profile) => {
      if (!replace) {
        const held = await hub.api.request("GET", "/api/env", { profile, schema: envListSchema });
        if (held[env]?.is_set) return;
      }
      await hub.api.request("PUT", "/api/env", {
        profile,
        body: { key: env, value },
        schema: z.unknown(),
      });
    }),
  );
}

/** Removes a service's key from every Bot. */
export async function removeKey(hub: HermesHub, env: string): Promise<void> {
  await hub.api.request("DELETE", "/api/env", { body: { key: env }, schema: z.unknown() });
  await Promise.all(
    (await otherBots(hub)).map((profile) =>
      hub.api
        .request("DELETE", "/api/env", { profile, body: { key: env }, schema: z.unknown() })
        .catch(goneAlready),
    ),
  );
}

/**
 * Hermes's running agents read keys from their environment; this rereads every Bot's after a
 * change. Best effort: a gateway that is not running reads the new files when it starts.
 */
export async function reloadKeys(hub: HermesHub): Promise<void> {
  const names = await hub.listBots().then(
    (rows) => rows.map((row) => row.name),
    () => ["default"],
  );
  await Promise.all(
    names.map((name) =>
      hub
        .bot(name)
        .call("reload.env", {}, z.object({ updated: z.number().nullish() }))
        .catch(() => undefined),
    ),
  );
}

// ── Several keys and accounts per service ──────────────────────────────────

const poolEntrySchema = z.object({
  /** 1-based position, which a removal names; it shifts when an earlier entry goes. */
  index: z.number().int(),
  id: z.string(),
  label: z.string().nullish(),
  auth_type: z.string().nullish(),
  /** `env:<VAR>` for a key in Hermes's `.env`, `manual` for one added to the pool, else a sign-in. */
  source: z.string().nullish(),
  /** `ok`, `exhausted` (resting after a limit) or `dead` (a sign-in that can no longer refresh). */
  last_status: z.string().nullish(),
  request_count: z.number().nullish(),
  token_preview: z.string().nullish(),
});
export type HermesPoolEntry = z.infer<typeof poolEntrySchema>;

const poolSchema = z.object({
  providers: z.array(z.object({ provider: z.string(), entries: z.array(poolEntrySchema) })),
});

/**
 * The profile whose pool holds the company's keys: every Bot reads the main Bot's keys. Named on
 * every pool call, because Hermes refuses a removal on a backend that serves several profiles
 * unless the request names one.
 */
const POOL_PROFILE = "default";

/**
 * The credentials Hermes rotates between for `provider` (its credential pool): every key and
 * sign-in, in the order the pool tries them.
 */
export async function readPool(hub: HermesHub, provider: string): Promise<HermesPoolEntry[]> {
  const pool = await hub.api.request("GET", "/api/credentials/pool", {
    profile: POOL_PROFILE,
    schema: poolSchema,
  });
  return pool.providers.find((row) => row.provider === provider)?.entries ?? [];
}

/**
 * Adds another API key to `provider`'s pool, beside the ones it has. Hermes stores it in its own
 * credential store; the value is never logged. Signing in to a second account is not served over
 * Hermes's API at 0.23.6 (`CredentialPoolAdd` takes keys only).
 */
export async function addPoolKey(
  hub: HermesHub,
  provider: string,
  apiKey: string,
  label?: string,
): Promise<void> {
  await hub.api.request("POST", "/api/credentials/pool", {
    profile: POOL_PROFILE,
    body: { provider, api_key: apiKey, ...(label ? { label } : {}) },
    schema: z.object({ ok: z.boolean() }),
  });
}

/**
 * Removes the pool entry `id`, found by its current position. Hermes cleans the entry's source
 * too (a `.env` key, a sign-in) so it does not come back on the next read. False when it is gone.
 */
export async function removePoolEntry(
  hub: HermesHub,
  provider: string,
  id: string,
): Promise<boolean> {
  const entry = (await readPool(hub, provider)).find((row) => row.id === id);
  if (!entry) return false;
  try {
    await hub.api.request(
      "DELETE",
      `/api/credentials/pool/${encodeURIComponent(provider)}/${entry.index}`,
      { profile: POOL_PROFILE, schema: z.unknown() },
    );
  } catch (error) {
    if (error instanceof HermesApiError && error.status === 404) return false;
    throw error;
  }
  return true;
}

/** How a pool picks among healthy credentials (`credential_pool_strategies.<provider>`). */
export const POOL_STRATEGIES = ["fill_first", "round_robin", "least_used", "random"] as const;
export type PoolStrategy = (typeof POOL_STRATEGIES)[number];

const strategiesSchema = z.object({
  credential_pool_strategies: z.record(z.string(), z.unknown()).nullish(),
});

/** The main Bot's strategy for `provider`; Hermes uses `fill_first` for anything else. */
export async function readPoolStrategy(hub: HermesHub, provider: string): Promise<PoolStrategy> {
  const config = await hub.api.request("GET", "/api/config", { schema: strategiesSchema });
  const raw = config.credential_pool_strategies?.[provider];
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return (POOL_STRATEGIES as readonly string[]).includes(value)
    ? (value as PoolStrategy)
    : "fill_first";
}

/** The names of every Bot, the main Bot first: a company-wide setting is written on each. */
export async function everyBot(hub: HermesHub): Promise<string[]> {
  const others = (await hub.listBots()).map((bot) => bot.name).filter((name) => name !== "default");
  return ["default", ...others];
}

/**
 * Runs `write` for the main Bot, then for every other Bot unless `goOn` says no to the main Bot's
 * answer, which it returns. A refusal on the main Bot fails the call before any other Bot changed;
 * one on another Bot leaves that Bot as it was.
 */
async function onEveryBot<T>(
  hub: HermesHub,
  write: (profile: string) => Promise<T>,
  goOn: (answer: T) => boolean = () => true,
): Promise<T> {
  const [main, ...others] = await everyBot(hub);
  const answer = await write(main ?? "default");
  if (goOn(answer)) for (const profile of others) await write(profile).catch(() => undefined);
  return answer;
}

/** Writes `config` on every Bot. */
export async function writeEveryBot(
  hub: HermesHub,
  config: Record<string, unknown> | ((profile: string) => Promise<Record<string, unknown>>),
): Promise<void> {
  await onEveryBot(hub, async (profile) =>
    hub.api.request("PUT", "/api/config", {
      profile,
      body: { config: typeof config === "function" ? await config(profile) : config },
      schema: z.object({ ok: z.literal(true) }),
    }),
  );
}

export async function setPoolStrategy(
  hub: HermesHub,
  provider: string,
  strategy: PoolStrategy,
): Promise<void> {
  await writeEveryBot(hub, { credential_pool_strategies: { [provider]: strategy } });
}

// ── Backup models ──────────────────────────────────────────────────────────

/**
 * One step of Hermes's fallback chain (`fallback_providers`). Entries written outside Novogent may
 * carry `base_url` or `key_env`; they ride along unchanged when the chain is reordered.
 */
const backupEntrySchema = z
  .object({ provider: z.string().nullish(), model: z.string().nullish() })
  .catchall(z.unknown());
export type HermesBackupEntry = z.infer<typeof backupEntrySchema>;

const backupConfigSchema = z.object({
  fallback_providers: z.array(z.unknown()).nullish(),
  fallback_model: z.unknown().nullish(),
  fallback: z.object({ min_switch_reset_seconds: z.number().nullish() }).partial().nullish(),
});

export interface HermesBackups {
  /** The chain in the order Hermes tries it; only entries with a provider and a model count. */
  entries: (HermesBackupEntry & { provider: string; model: string })[];
  /** A primary whose limit ends sooner than this many seconds is waited out; 0 always switches. */
  waitSeconds: number;
}

const usableEntry = (raw: unknown) => {
  const parsed = backupEntrySchema.safeParse(raw);
  if (!parsed.success) return null;
  const provider = parsed.data.provider?.trim() ?? "";
  const model = parsed.data.model?.trim() ?? "";
  return provider && model ? { ...parsed.data, provider, model } : null;
};

/**
 * The main Bot's backup models. The legacy single `fallback_model` counts while the list is empty,
 * as Hermes reads it.
 */
export async function readBackups(hub: HermesHub, profile = "default"): Promise<HermesBackups> {
  const config = await hub.api.request("GET", "/api/config", {
    profile,
    schema: backupConfigSchema,
  });
  const list = (config.fallback_providers ?? []).map(usableEntry).filter((e) => e !== null);
  const legacy = list.length === 0 ? usableEntry(config.fallback_model) : null;
  return {
    entries: legacy ? [legacy] : list,
    waitSeconds: Math.max(0, config.fallback?.min_switch_reset_seconds ?? 0),
  };
}

/**
 * Replaces every Bot's chain with `entries`. A Bot's legacy `fallback_model` is blanked, because
 * Hermes would read it again once the list is empty; Hermes's config merge cannot delete a key.
 */
export async function setBackups(
  hub: HermesHub,
  entries: readonly HermesBackupEntry[],
  waitSeconds: number,
): Promise<void> {
  await writeEveryBot(hub, async (profile) => {
    const config = await hub.api.request("GET", "/api/config", {
      profile,
      schema: backupConfigSchema,
    });
    return {
      fallback_providers: entries,
      ...(usableEntry(config.fallback_model)
        ? { fallback_model: { provider: "", model: "" } }
        : {}),
      fallback: { min_switch_reset_seconds: Math.max(0, Math.round(waitSeconds)) },
    };
  });
}

/**
 * Gives a new Bot the company's model settings that live in each Bot's own config: the backup
 * models, the helper models, how each service's keys take turns and what a Claude plan does once it
 * runs out. Its model and accounts come with Bot Mode.
 */
async function followMainModels(hub: HermesHub, profile: string): Promise<void> {
  if (profile === "default") return;
  const [backups, helpers, strategies, overage] = await Promise.all([
    readBackups(hub),
    helperModels(hub),
    hub.api.request("GET", "/api/config", { schema: strategiesSchema }),
    readOverageSetting(hub, "default"),
  ]);
  await hub.api.request("PUT", "/api/config", {
    profile,
    body: {
      config: {
        fallback_providers: backups.entries,
        fallback: { min_switch_reset_seconds: backups.waitSeconds },
        auxiliary: Object.fromEntries(
          helpers.map(({ task, ...pick }) => [task, helperConfig(pick)]),
        ),
        credential_pool_strategies: strategies.credential_pool_strategies ?? {},
        ...overageConfig(overage ?? OVERAGE_SETTING.stop),
      },
    },
    schema: z.object({ ok: z.literal(true) }),
  });
}

// ── A Claude plan that runs out ────────────────────────────────────────────

/**
 * Hermes's official plugin that runs Bots on a Claude Pro/Max plan through the Claude Code
 * program itself, which Anthropic's terms allow for a person's own plan.
 */
export const CLAUDE_PLAN = "claude-subscription-directsdk-experimental";

/** Names Novogent shows in place of a technical one: product names, the same in every language. */
const SERVICE_NAMES: Record<string, string> = {
  [CLAUDE_PLAN]: "Claude Pro/Max",
  "openai-codex": "ChatGPT",
};

/** The name Novogent shows for a service Hermes names `name`. */
export const serviceName = (id: string, name: string): string => SERVICE_NAMES[id] ?? name;

/** What a Bot on a Claude plan does once the plan is used up: stop, or go on into paid extra usage. */
export type PlanOverage = "stop" | "keepGoing";

/** The plugin's `extra_usage` values; going on logs one warning per window, which `allow` does not. */
const OVERAGE_SETTING = { stop: "stop", keepGoing: "notify" } as const satisfies Record<
  PlanOverage,
  string
>;

const overageSchema = z.object({
  plugins: z
    .object({
      entries: z
        .record(
          z.string(),
          z
            .object({
              settings: z.object({ extra_usage: z.string().nullish() }).nullish(),
            })
            .nullish(),
        )
        .nullish(),
    })
    .nullish(),
});

const overageConfig = (value: string) => ({
  plugins: { entries: { [CLAUDE_PLAN]: { settings: { extra_usage: value } } } },
});

/** The Bot's own `extra_usage` value, or null when it has none and the plugin's default applies. */
async function readOverageSetting(hub: HermesHub, profile: string): Promise<string | null> {
  const config = await hub.api.request("GET", "/api/config", { profile, schema: overageSchema });
  const value = config.plugins?.entries?.[CLAUDE_PLAN]?.settings?.extra_usage;
  return typeof value === "string" && value.trim() ? value.trim().toLowerCase() : null;
}

/**
 * What the main Bot does once its Claude plan runs out. With no value of its own the plugin
 * goes on (`notify`); `ask` holds every request until a person allows more, so it reads as stop.
 */
export async function readPlanOverage(hub: HermesHub): Promise<PlanOverage> {
  const value = (await readOverageSetting(hub, "default")) ?? "notify";
  return value === "allow" || value === "notify" ? "keepGoing" : "stop";
}

/** Sets what every Bot does once its Claude plan runs out. */
export async function setPlanOverage(hub: HermesHub, overage: PlanOverage): Promise<void> {
  await writeEveryBot(hub, overageConfig(OVERAGE_SETTING[overage]));
}

/**
 * Gives every Bot without a value of its own the company default, stop, so a used-up plan never
 * goes on into paid extra usage unless a person chose that. Written whether or not the plugin is
 * there, so it holds from the moment the plugin is added. Returns the Bots it did not reach.
 */
export async function keepPlanStops(hub: HermesHub): Promise<string[]> {
  const failed: string[] = [];
  for (const profile of await everyBot(hub)) {
    try {
      if ((await readOverageSetting(hub, profile)) !== null) continue;
      await hub.api.request("PUT", "/api/config", {
        profile,
        body: { config: overageConfig(OVERAGE_SETTING.stop) },
        schema: z.object({ ok: z.literal(true) }),
      });
    } catch {
      failed.push(profile);
    }
  }
  return failed;
}

// ── Logins of other programs ───────────────────────────────────────────────

/**
 * Hermes borrows the Claude Code and Codex command-line logins it finds on the server unless told
 * not to (`auth.adopt_external_logins`, user-guide/security.md "Borrowed CLI logins"). A borrowed
 * Claude Code login runs a Claude plan outside the Claude Code program, which Anthropic's terms do
 * not allow, and two programs on one login's rotating tokens sign each other out.
 */
const OWN_LOGINS = { auth: { adopt_external_logins: false } };

const ownLoginsSchema = z.object({
  auth: z.object({ adopt_external_logins: z.boolean().nullish() }).nullish(),
});

/** Keeps one Bot on the accounts connected in Novogent. */
export async function ownLoginsOnly(hub: HermesHub, profile: string): Promise<void> {
  const config = await hub.api.request("GET", "/api/config", { profile, schema: ownLoginsSchema });
  if (config.auth?.adopt_external_logins === false) return;
  await hub.api.request("PUT", "/api/config", {
    profile,
    body: { config: OWN_LOGINS },
    schema: z.object({ ok: z.literal(true) }),
  });
}

/** Keeps every Bot on the accounts connected in Novogent. Returns the Bots it did not reach. */
export async function keepOwnLogins(hub: HermesHub): Promise<string[]> {
  const failed: string[] = [];
  for (const profile of await everyBot(hub)) {
    await ownLoginsOnly(hub, profile).catch(() => failed.push(profile));
  }
  return failed;
}

// ── Model servers ──────────────────────────────────────────────────────────

/** Whether a host is on the company's own network: this machine, the LAN or a tailnet. */
export function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h === "::1") return true;
  if (!h.includes(".") && !h.includes(":")) return true;
  if (/\.(local|lan|home|internal|home\.arpa|ts\.net)$/.test(h)) return true;
  const ip = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(h);
  if (ip) {
    const a = Number(ip[1]);
    const b = Number(ip[2]);
    return (
      a === 10 ||
      a === 127 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254)
    );
  }
  return /^(f[cd]|fe80)/.test(h);
}

/**
 * The addresses to try for what a person typed, best first, or null when it is not an address.
 * Without a scheme, a server at home is plain http and one online is https.
 */
export function addressesFor(input: string): string[] | null {
  const typed = input.trim();
  if (!typed || /\s/.test(typed)) return null;
  const scheme = /^(https?):\/\//i.exec(typed)?.[1]?.toLowerCase();
  let url: URL;
  try {
    url = new URL(scheme ? typed : `http://${typed}`);
  } catch {
    return null;
  }
  if (!url.hostname) return null;
  const at = (s: string) => `${s}://${url.host}${url.pathname.replace(/\/+$/, "")}${url.search}`;
  const home = isPrivateHost(url.hostname);
  if (scheme === "https" || (scheme === "http" && home)) return [at(scheme)];
  if (home) return [at("http")];
  return scheme ? [at("http"), at("https")] : [at("https"), at("http")];
}

/** The usual ports of model servers people run at home. */
const HOME_SERVER_PORTS: Record<string, string> = { "11434": "Ollama", "1234": "LM Studio" };

/** "Ollama", "LM Studio", else the address itself ("192.168.1.20:8000", "llm.example.com"). */
export function serverName(baseUrl: string): string {
  try {
    const url = new URL(baseUrl);
    const known = HOME_SERVER_PORTS[url.port];
    return known && isPrivateHost(url.hostname) ? known : url.host;
  } catch {
    return baseUrl;
  }
}

/** Why a model server cannot be used, and so which field the person can fix. */
export type ServerProblem =
  | "address"
  | "unreachable"
  | "needsKey"
  | "keyRejected"
  | "notModels"
  | "noModels";

export type ServerProbe =
  | { ok: true; baseUrl: string; models: string[] }
  | { ok: false; problem: ServerProblem };

/**
 * What answers at an address, as Hermes sees it from its side of the network: each likely scheme in
 * turn. The key travels only with the probe.
 */
export async function probeServer(
  hub: HermesHub,
  input: string,
  apiKey?: string,
): Promise<ServerProbe> {
  const urls = addressesFor(input);
  if (!urls) return { ok: false, problem: "address" };
  let url = urls[0] ?? "";
  let result: HermesValidation | null = null;
  for (url of urls) {
    result = await hub.api.request("POST", "/api/providers/validate", {
      body: { key: "OPENAI_BASE_URL", value: url, ...(apiKey ? { api_key: apiKey } : {}) },
      schema: validationSchema,
    });
    // A host that only redirects plain http answers 30x: try the next scheme.
    if (result.reachable && !/HTTP 30\d\b/.test(result.message ?? "")) break;
  }
  if (!result?.reachable) return { ok: false, problem: "unreachable" };
  if (!result.ok && /HTTP 40[13]\b/.test(result.message ?? "")) {
    return { ok: false, problem: apiKey ? "keyRejected" : "needsKey" };
  }
  if (!result.ok) return { ok: false, problem: "notModels" };
  const models = result.models ?? [];
  if (models.length === 0) {
    let host = "";
    try {
      host = new URL(url).hostname;
    } catch {
      // Unreadable: treated as online below.
    }
    // Online, an empty list usually means a missing key.
    return { ok: false, problem: !apiKey && !isPrivateHost(host) ? "needsKey" : "noModels" };
  }
  return { ok: true, baseUrl: result.resolved_base_url || url, models };
}

/** A new server's Hermes id: its host as a slug, numbered when taken; ids name providers too. */
export function endpointId(baseUrl: string, taken: readonly string[]): string {
  let host = "server";
  try {
    host = new URL(baseUrl).host;
  } catch {
    // Keep the fallback.
  }
  const slug =
    host
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^[-_]+|[-_]+$/g, "") || "server";
  let id = slug;
  for (let n = 2; taken.includes(id); n++) id = `${slug}-${n}`;
  return id;
}

export interface EndpointSave {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  models: string[];
  apiKey?: string;
  makeDefault: boolean;
}

/**
 * Saves a model server for every Bot, once per address however often it is chosen; only the main
 * Bot takes it as its model when `makeDefault` asks.
 */
export async function saveEndpoint(hub: HermesHub, save: EndpointSave): Promise<void> {
  const body = {
    id: save.id,
    name: save.name,
    base_url: save.baseUrl,
    model: save.model,
    models: save.models,
    ...(save.apiKey ? { api_key: save.apiKey } : {}),
  };
  await hub.api.request("POST", "/api/providers/custom-endpoints", {
    body: { ...body, make_default: save.makeDefault },
    schema: z.unknown(),
  });
  await Promise.all(
    (await otherBots(hub)).map((profile) =>
      hub.api.request("POST", "/api/providers/custom-endpoints", {
        profile,
        body: { ...body, make_default: false },
        schema: z.unknown(),
      }),
    ),
  );
}

/** Removes a model server from every Bot. */
export async function removeEndpoint(hub: HermesHub, id: string): Promise<void> {
  const path = `/api/providers/custom-endpoints/${encodeURIComponent(id)}`;
  await hub.api.request("DELETE", path, { schema: z.unknown() });
  await Promise.all(
    (await otherBots(hub)).map((profile) =>
      hub.api.request("DELETE", path, { profile, schema: z.unknown() }).catch(goneAlready),
    ),
  );
}

// ── The main Bot's model ───────────────────────────────────────────────────

/**
 * Makes `model` of `provider` the main Bot's model, which new Bots start with. Returns what Hermes
 * warns of first, as `assignModel` does.
 */
export const setMainModel = (
  hub: HermesHub,
  provider: string,
  model: string,
  confirmed: boolean,
): Promise<ModelWarning[]> =>
  assignModel(hub, "default", { scope: "main", provider, model }, confirmed);

// ── Helper models ──────────────────────────────────────────────────────────

/** The small jobs Hermes runs on a helper model that Novogent offers a choice for. */
export const HELPER_TASKS = ["title_generation", "compression", "vision"] as const;
export type HelperTask = (typeof HELPER_TASKS)[number];

const auxiliarySchema = z.object({
  tasks: z.array(z.object({ task: z.string(), provider: z.string(), model: z.string() })),
});

/**
 * The model each helper job runs on, from the main profile's `auxiliary` config; null when the
 * job is automatic (Hermes picks a cheap model of the main model's service).
 */
export async function helperModels(
  hub: HermesHub,
): Promise<{ task: HelperTask; provider: string | null; model: string | null }[]> {
  const result = await hub.api.request("GET", "/api/model/auxiliary", { schema: auxiliarySchema });
  return HELPER_TASKS.map((task) => {
    const row = result.tasks.find((each) => each.task === task);
    const auto = !row || !row.model || row.provider === "auto";
    return { task, provider: auto ? null : row.provider, model: auto ? null : row.model };
  });
}

/** A helper job's model as Hermes writes it; automatic is the `auto` provider with no model. */
const helperConfig = (pick: { provider: string | null; model: string | null } | null) => ({
  provider: pick?.provider ?? "auto",
  model: pick?.model ?? "",
});

/**
 * Puts a helper job on `pick` for every Bot, or back to automatic with null. Returns what Hermes
 * warns of first, as `assignModel` does; it warns of the model, so the main Bot's answer counts for
 * every Bot.
 */
export const setHelperModel = (
  hub: HermesHub,
  task: HelperTask,
  pick: { provider: string; model: string } | null,
  confirmed: boolean,
): Promise<ModelWarning[]> =>
  onEveryBot(
    hub,
    (profile) =>
      assignModel(
        hub,
        profile,
        { scope: "auxiliary", task, ...helperConfig(pick) },
        confirmed || profile !== "default",
      ),
    (warnings) => warnings.length === 0,
  );

/** The model Hermes would pick for a freshly connected provider, or "" when it has none. */
export async function recommendedModel(hub: HermesHub, provider: string): Promise<string> {
  const result = await hub.api.request("GET", "/api/model/recommended-default", {
    query: { provider },
    schema: z.object({ model: z.string().nullish() }),
  });
  return result.model ?? "";
}

/**
 * After a service is connected or removed, gives the main Bot a model when it has none that works:
 * the main model's provider is gone, or there never was one. A working choice is left alone, and so
 * is one whose sign-in expired: the person is told to sign in again, not moved to another service.
 * `allowed` keeps out the services Bots may not use.
 */
export async function adoptIfNone(
  hub: HermesHub,
  prefer?: string,
  allowed: (service: string) => boolean = () => true,
): Promise<void> {
  await reloadKeys(hub);
  const options = await hub.api.request("GET", "/api/model/options", {
    query: CONNECTED_ONLY,
    schema: modelOptionsSchema,
  });
  const connected = connectedProviders(options);
  const current = connected.find((p) => p.is_current);
  if (current && signInExpired(current)) return;
  if (current && options.model && current.models.includes(options.model)) return;
  const usable = connected.filter((p) => !signInExpired(p) && allowed(p.slug));
  const next =
    usable.find((p) => p.slug === prefer || (p.aliases ?? []).includes(prefer ?? "")) ?? usable[0];
  if (!next) return;
  const model = (await recommendedModel(hub, next.slug).catch(() => "")) || next.models[0];
  if (model) await setMainModel(hub, next.slug, model, true);
}

// ── Pictures ───────────────────────────────────────────────────────────────

const toolsetSchema = z.array(z.object({ name: z.string(), enabled: z.boolean() }));
const imageConfigSchema = z.object({
  providers: z.array(
    z.object({ name: z.string(), is_active: z.boolean(), status: z.string().nullish() }),
  ),
});

/** Hermes's picture tool for one Bot: whether it is on, and the service that draws. */
export interface Pictures {
  on: boolean;
  /** The service that draws (Hermes's name for it), or null when none is ready. */
  via: string | null;
}

const IMAGE_TOOLSET = "image_gen";

async function readImageSetup(hub: HermesHub, profile: string) {
  const [toolsets, config] = await Promise.all([
    hub.api.request("GET", "/api/tools/toolsets", { profile, schema: toolsetSchema }),
    hub.api.request("GET", `/api/tools/toolsets/${IMAGE_TOOLSET}/config`, {
      profile,
      schema: imageConfigSchema,
    }),
  ]);
  const enabled = toolsets.some((t) => t.name === IMAGE_TOOLSET && t.enabled);
  const active = config.providers.find((p) => p.is_active && p.status === "ready");
  // The first service already set up to draw, in Hermes's own order.
  const ready = active ?? config.providers.find((p) => p.status === "ready");
  return { enabled, active, ready };
}

export async function readPictures(hub: HermesHub, profile: string): Promise<Pictures> {
  const setup = await readImageSetup(hub, profile);
  return { on: setup.enabled && Boolean(setup.active), via: setup.ready?.name ?? null };
}

/** Turns one Bot's picture tool on with a ready service, or off. */
export async function setPictures(hub: HermesHub, profile: string, on: boolean): Promise<void> {
  const setup = await readImageSetup(hub, profile);
  if (on) {
    if (!setup.ready) throw new Error("No picture service is ready");
    if (!setup.active) {
      await hub.api.request("PUT", `/api/tools/toolsets/${IMAGE_TOOLSET}/provider`, {
        profile,
        body: { provider: setup.ready.name },
        schema: z.unknown(),
      });
    }
    if (!setup.enabled) await setToolsetEnabled(hub.api, profile, IMAGE_TOOLSET, true);
  } else {
    // Written even when the list says off: that holds for the Bot's own chats, not its channels.
    await setToolsetEnabled(hub.api, profile, IMAGE_TOOLSET, false);
  }
}

/**
 * Gives a new Bot the choices Settings makes for every Bot at once: pictures, backup and helper
 * models, how each service's keys take turns, and only the logins connected in Novogent. One that
 * fails leaves the others made.
 */
export async function followMain(hub: HermesHub, profile: string): Promise<void> {
  const results = await Promise.allSettled([
    readPictures(hub, "default").then((main) => setPictures(hub, profile, main.on)),
    followMainModels(hub, profile),
    ownLoginsOnly(hub, profile),
  ]);
  const failed = results.find((result) => result.status === "rejected");
  if (failed) throw failed.reason;
}

function describe(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object" && "detail" in detail) {
    return typeof detail.detail === "string" ? detail.detail : "";
  }
  return "";
}
