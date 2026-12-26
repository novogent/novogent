import { randomUUID } from "node:crypto";
import { accounts, HermesApiError, plansOnly, signInEnds, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { modelCommand, ModelRefusal } from "./model-command";
import {
  accountsOverviewSchema,
  addKeyInputSchema,
  billedBotsSchema,
  connectWaysSchema,
  credentialIdSchema,
  keyOrderSchema,
  probeServerInputSchema,
  saveServerInputSchema,
  serverFoundSchema,
  serviceDetailSchema,
  helperModelSchema,
  setBackupsInputSchema,
  setPlanOverageInputSchema,
  setDefaultInputSchema,
  setHelperInputSchema,
  signInProviderIdSchema,
  signInSessionSchema,
  signInStartSchema,
  signInStateSchema,
  signInSubmitInputSchema,
  type Backups,
  type ConnectWays,
  type Credential,
  type KeyOption,
  type KeyOrder,
  type ModelChoice,
  type PlanAccount,
  type PlanWindow,
  type Service,
  type SignInOption,
  type SignInStart,
  type TerminalSignIn,
} from "../schemas/accounts";
import { serviceIdSchema } from "../schemas/service-id";
import { setModelResult, setModelResultSchema } from "../schemas/models";

const okSchema = z.object({ ok: z.boolean() });

/** How long one sign-in poll waits on Hermes for a change before it answers "pending". */
const SIGN_IN_WAIT_SECONDS = 20;

/** Services offered first in "Add a service"; every other one Hermes knows follows by name. */
const FIRST_KEYS = ["openrouter", "openai-api", "anthropic", "gemini", "xai", "deepseek"];

/** Claude Code's own sign-in, the one a Claude plan allows; Novogent never runs it. */
const CLAUDE_SIGN_IN = "claude auth login";

const date = (value: string | null | undefined): Date | null => {
  if (!value) return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at;
};

/** The period a Hermes window label names ("Session", "Rolling window", "Current week", "This month", "Today"). */
function periodOf(label: string): PlanWindow["period"] {
  if (/session|rolling|\b\d+\s*-?\s*h(ours?)?\b/i.test(label)) return "session";
  if (/week/i.test(label)) return "week";
  if (/month/i.test(label)) return "month";
  if (/\bday\b|daily|today/i.test(label)) return "day";
  return null;
}

const PERIOD_WORDS = /\b(current|this|session|weekly|week|monthly|month|daily|day|today)\b|[()]/gi;

function windowsOf(raw: accounts.HermesUsageWindow[] | null | undefined): PlanWindow[] {
  return (raw ?? [])
    .filter((w) => typeof w.used_percent === "number")
    .map((w) => {
      const label = w.label?.trim() ?? "";
      const family =
        w.scope === "model" ? label.replace(PERIOD_WORDS, "").replace(/\s+/g, " ").trim() : "";
      return {
        period: periodOf(label),
        family: w.scope === "model" ? family || label : null,
        label,
        left: Math.round(Math.max(0, Math.min(100, 100 - (w.used_percent ?? 0)))),
        resetsAt: date(w.resets_at),
      };
    });
}

/** Room left on an account: its tightest window over the whole account, 100 with none. */
const roomOf = (windows: PlanWindow[]) =>
  Math.min(100, ...windows.filter((w) => w.family === null).map((w) => w.left));

/**
 * A plan's windows as what is left. With several accounts signed in Hermes moves between them,
 * so the account with the most room is the honest answer for the service as a whole.
 */
export function planOf(usage: accounts.HermesUsage | null | undefined): PlanWindow[] {
  const own = windowsOf(usage?.windows);
  if (own.length) return own;
  const best = (usage?.accounts ?? [])
    .filter((a) => a.state !== "unavailable")
    .map((a) => windowsOf(a.windows))
    .filter((w) => w.length > 0)
    .sort((a, b) => roomOf(b) - roomOf(a))[0];
  return best ?? [];
}

const ACCOUNT_STATES = new Set<string>(["ready", "limited", "unavailable", "unknown"]);

/** Each account's own plan, when Hermes reports a service's accounts one by one. */
export function planAccountsOf(usage: accounts.HermesUsage | null | undefined): PlanAccount[] {
  const rows = usage?.accounts ?? [];
  if (rows.length < 2) return [];
  return rows.map((row) => ({
    state: ACCOUNT_STATES.has(row.state ?? "")
      ? (row.state as PlanAccount["state"])
      : ("unknown" as const),
    windows: windowsOf(row.windows),
    resetsAt: date(row.resets_at),
  }));
}

/** The dated reading Hermes keeps while it cannot refresh a plan; never mixed with live windows. */
export function planLastOf(usage: accounts.HermesUsage | null | undefined): Service["planLast"] {
  const readAt = date(usage?.last_known?.as_of);
  const windows = windowsOf(usage?.last_known?.windows);
  return readAt && windows.length > 0 ? { windows, readAt } : null;
}

/** The models of a service resting at their own limit, soonest back first. */
export function restingModelsOf(limit: accounts.HermesLimit | null | undefined, now: number) {
  if (limit?.scope !== "models") return [];
  return Object.entries(limit.models ?? {})
    .map(([model, at]) => ({ model, until: date(at) }))
    .filter((row): row is { model: string; until: Date } => (row.until?.getTime() ?? 0) > now)
    .sort((a, b) => a.until.getTime() - b.until.getTime());
}

/** When a whole service at its limit is back; null when it is not resting or that has passed. */
export function restingUntil(limit: accounts.HermesLimit | null | undefined, now: number) {
  if (limit?.scope !== "account") return null;
  const at = date(limit.resets_at);
  return at && at.getTime() > now ? at : null;
}

/** «redacted:sk-o...1c65» → "1c65". */
export function keyEnding(preview: string | null): string | null {
  return /\.\.\.(\w{2,6})»?$/.exec(preview ?? "")?.[1] ?? null;
}

const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

const isPrivateUrl = (url: string) => {
  try {
    return accounts.isPrivateHost(new URL(url).hostname);
  } catch {
    return false;
  }
};

/** The connected services as Novogent shows them, the one the main Bot uses first. */
export function toServices(found: accounts.HermesAccounts, now = Date.now()): Service[] {
  return accounts
    .connectedProviders(found.options)
    .map((row): Service => {
      const link = accounts.linkOf(row, found);
      const base = {
        id: row.slug,
        name: accounts.serviceName(row.slug, row.name),
        current: row.is_current === true,
        models: row.models,
        plan: planOf(row.usage),
        planAccounts: planAccountsOf(row.usage),
        planLast: planLastOf(row.usage),
        restingUntil: restingUntil(row.limit, now),
        restingModels: restingModelsOf(row.limit, now),
        keyEnding: null,
        host: null,
        private: false,
        perCall: plansOnly.billsPerCall(row, found),
        removable: false,
        expiredSignIn: accounts.signInExpired(row) ? { account: row.reauth_email ?? null } : null,
      };
      switch (link.kind) {
        case "account":
          return { ...base, kind: "account", removable: link.removable };
        case "server":
          return {
            ...base,
            kind: "server",
            name: link.endpoint.name,
            host: hostOf(link.endpoint.base_url),
            private: isPrivateUrl(link.endpoint.base_url),
            removable: true,
          };
        case "key":
          return { ...base, kind: "key", keyEnding: keyEnding(link.preview), removable: true };
        case "local":
          return { ...base, kind: "local", private: true };
        case "other":
          return { ...base, kind: "other" };
      }
    })
    .sort((a, b) => Number(b.current) - Number(a.current));
}

/**
 * The main Bot's model while a connected service still offers it, or while its service waits for
 * someone to sign in again (Hermes lists such a service with no models).
 */
export function defaultModelOf(options: accounts.HermesModelOptions): ModelChoice | null {
  const current = accounts.connectedProviders(options).find((p) => p.is_current);
  if (!current || !options.model) return null;
  if (!accounts.signInExpired(current) && !current.models.includes(options.model)) return null;
  return { service: current.slug, model: options.model };
}

/** How an account signs in from here, or null when Hermes serves its sign-in only outside its API. */
function signInWayOf(flow: string): "code" | "page" | null {
  if (flow === "device_code") return "code";
  if (flow === "pkce") return "page";
  return null;
}

/**
 * Services Hermes lists in its key settings that take no key: their setup is a cloud region,
 * profile or credentials file on the server (AWS Bedrock, Vertex AI). Address-only rows are
 * left out, since another row of the same provider carries its key.
 */
function settingsOnlyServices(env: Record<string, accounts.HermesEnvRow>): string[] {
  const byProvider = new Map<string, { label: string; key: boolean; setting: boolean }>();
  for (const [name, row] of Object.entries(env)) {
    if (row.category !== "provider" || !row.provider) continue;
    const seen = byProvider.get(row.provider) ?? {
      label: row.provider_label || row.provider,
      key: false,
      setting: false,
    };
    if (row.is_password) seen.key = true;
    else if (!name.endsWith("_BASE_URL")) seen.setting = true;
    byProvider.set(row.provider, seen);
  }
  return [...byProvider.values()]
    .filter((p) => p.setting && !p.key)
    .map((p) => p.label)
    .sort((a, b) => a.localeCompare(b));
}

/** Every service that takes a key, as the ways to connect offer it. */
function keyOptions(found: accounts.HermesAccounts): KeyOption[] {
  return accounts.keyProviders(found.env).map((k) => ({
    key: k.env,
    service: k.provider,
    name: k.label,
    keysUrl: k.keysUrl,
    connected: found.env[k.env]?.is_set === true,
  }));
}

/**
 * Sign-ins Novogent does not offer: they use a Claude plan's sign-in outside the Claude Code
 * program, which Anthropic's terms do not allow. A Claude plan connects through `CLAUDE_PLAN`.
 */
const UNOFFERED_SIGN_INS = new Set(["anthropic", "claude-code"]);

/** Every sign-in Novogent offers, under the name Novogent shows. */
function offeredSignIns(found: accounts.HermesAccounts) {
  return found.signIns
    .filter((s) => !UNOFFERED_SIGN_INS.has(s.id))
    .map((s) => ({ ...s, name: accounts.serviceName(s.id, s.name) }));
}

/** Every account that signs in from here. */
function signInOptions(found: accounts.HermesAccounts): SignInOption[] {
  return offeredSignIns(found).flatMap((s) => {
    const way = signInWayOf(s.flow);
    return way ? [{ id: s.id, name: s.name, way, connected: s.status.logged_in === true }] : [];
  });
}

/**
 * Every account that signs in only from the server's terminal, with Hermes's command for it. A
 * Claude plan signs in with Claude Code's own command; Hermes's adds a further login to a pool.
 */
function terminalSignIns(found: accounts.HermesAccounts): TerminalSignIn[] {
  return offeredSignIns(found).flatMap((s) => {
    const command = s.id === accounts.CLAUDE_PLAN ? CLAUDE_SIGN_IN : s.cli_command?.trim();
    return signInWayOf(s.flow) === null && command
      ? [{ id: s.id, name: s.name, command, connected: s.status.logged_in === true }]
      : [];
  });
}

export function toConnectWays(found: accounts.HermesAccounts): ConnectWays {
  const rank = (service: string) => {
    const at = FIRST_KEYS.indexOf(service);
    return at === -1 ? FIRST_KEYS.length : at;
  };
  return {
    signIns: signInOptions(found),
    terminal: terminalSignIns(found),
    notHere: settingsOnlyServices(found.env),
    keys: keyOptions(found).sort(
      (a, b) => rank(a.service) - rank(b.service) || a.name.localeCompare(b.name),
    ),
  };
}

/** The connected service `id` names, read together with every account; no row when it is not one. */
async function connectedService(hub: HermesHub, id: string) {
  const found = await accounts.readAccounts(hub);
  return { found, row: accounts.connectedProviders(found.options).find((p) => p.slug === id) };
}

/** The same, when Bots may think with it; a service billed per call is none while only plans are. */
async function usableService(hub: HermesHub, id: string) {
  const [service, plans] = await Promise.all([
    connectedService(hub, id),
    plansOnly.readPlansOnly(hub),
  ]);
  return plansOnly.allows(plans, id) ? service : { ...service, row: undefined };
}

/** After a service came or went: the main Bot gets a model when it has none, and plans are read. */
async function servicesChanged(hub: HermesHub, prefer?: string): Promise<void> {
  await plansOnly.refreshPlansOnly(hub);
  const plans = await plansOnly.readPlansOnly(hub);
  await accounts.adoptIfNone(hub, prefer, (service) => plansOnly.allows(plans, service));
}

/** The backup models as Novogent shows them, each marked by whether a connected service offers it. */
export function toBackups(
  backups: accounts.HermesBackups,
  options: accounts.HermesModelOptions,
): Backups {
  const connected = accounts.connectedProviders(options);
  return {
    models: backups.entries.map((entry) => {
      const row = connected.find(
        (p) => p.slug === entry.provider || (p.aliases ?? []).includes(entry.provider),
      );
      return {
        service: row?.slug ?? entry.provider,
        model: entry.model,
        // An entry with its own address resolves outside the connected services.
        ready: row ? row.models.includes(entry.model) : typeof entry.base_url === "string",
      };
    }),
    waitOutShortLimits: backups.waitSeconds > 0,
  };
}

/** Hermes's default for waiting out a limit instead of switching, when Novogent turns it on. */
const SHORT_LIMIT_SECONDS = 120;

const STRATEGY_OF: Record<KeyOrder, accounts.PoolStrategy> = {
  inOrder: "fill_first",
  takeTurns: "round_robin",
  leastUsed: "least_used",
  random: "random",
};
const ORDER_OF: Record<accounts.PoolStrategy, KeyOrder> = {
  fill_first: "inOrder",
  round_robin: "takeTurns",
  least_used: "leastUsed",
  random: "random",
};

/** One pool entry as Novogent shows it; Hermes's own preview gives a key's last characters. */
export function toCredential(entry: accounts.HermesPoolEntry): Credential {
  const account = entry.auth_type === "oauth";
  return {
    id: entry.id,
    kind: account ? "account" : "key",
    ending: account ? null : keyEnding(entry.token_preview ?? null),
    state:
      entry.last_status === "dead"
        ? "signedOut"
        : entry.last_status === "exhausted"
          ? "resting"
          : "ok",
    uses: Math.max(0, Math.round(entry.request_count ?? 0)),
  };
}

function toSignInStart(start: accounts.HermesSignInStart, now = Date.now()): SignInStart {
  const expiresAt = new Date(now + start.expires_in * 1000);
  return "auth_url" in start
    ? { session: start.session_id, code: null, url: start.auth_url, expiresAt }
    : { session: start.session_id, code: start.user_code, url: start.verification_url, expiresAt };
}

async function readPicturesState(hub: HermesHub) {
  const pictures = await accounts.readPictures(hub, "default");
  return { available: pictures.via !== null, on: pictures.on, via: pictures.via };
}

// Hermes issues session IDs in its own namespace. A return must name the same
// sign-in on the same connection, even if a different home issued that ID too.
interface SignIn {
  principal: string;
  session: string;
  provider: string;
  expires: number;
  submitting?: boolean;
  approved?: Promise<void>;
}
// A provider callback and the page's long poll can report the same approval.
function approve(hub: HermesHub, flow: SignIn) {
  return (flow.approved ??= servicesChanged(hub, flow.provider).catch(() => undefined));
}

const pending = new WeakMap<HermesHub, Map<string, SignIn>>();
function challenges(hub: HermesHub) {
  let active = pending.get(hub);
  if (!active) {
    active = new Map();
    pending.set(hub, active);
  }
  for (const [id, challenge] of active) if (challenge.expires <= Date.now()) active.delete(id);
  return active;
}
function challenge(
  hub: HermesHub,
  principal: string,
  { session, provider }: { session: string; provider?: string },
) {
  const match = challenges(hub).get(session);
  if (
    !match ||
    match.principal !== principal ||
    (provider !== undefined && match.provider !== provider)
  )
    return null;
  return match;
}

/** The services with the end of their sign-in, where one is known; never a reason to show none. */
async function withEnds(hub: HermesHub, services: Service[]): Promise<Service[]> {
  const signedIn = services.filter(({ kind, expiredSignIn }) => kind !== "key" && !expiredSignIn);
  if (signedIn.length === 0) return services;
  const ends = await signInEnds
    .readSignInEnds(
      hub,
      signedIn.map(({ id }) => id),
    )
    .catch(() => []);
  return services.map((service) => {
    const end = ends.find((each) => each.service === service.id);
    return end ? { ...service, signInEnds: new Date(end.endsAt) } : service;
  });
}

export const accountActions = {
  overview: modelCommand("overview", z.object({}), accountsOverviewSchema, async (hub) => {
    const [found, backups, pictures] = await Promise.all([
      accounts.readAccounts(hub),
      accounts.readBackups(hub),
      readPicturesState(hub).catch(() => ({ available: false, on: false, via: null })),
    ]);
    return {
      defaultModel: defaultModelOf(found.options),
      services: await withEnds(hub, toServices(found)),
      backups: toBackups(backups, found.options),
      pictures,
      canChange: false,
    };
  }),

  ways: modelCommand("ways", z.object({}), connectWaysSchema, async (hub) => {
    return toConnectWays(await accounts.readAccounts(hub));
  }),

  setDefault: modelCommand(
    "setDefault",
    setDefaultInputSchema,
    setModelResultSchema,
    async (hub, input) => {
      const { row } = await usableService(hub, input.service);
      if (!row?.models.includes(input.model)) throw new ModelRefusal("SERVICE_UNKNOWN");
      return setModelResult(
        await accounts.setMainModel(hub, row.slug, input.model, input.confirmed),
      );
    },
  ),

  /** The Bots whose own model is billed per call, by the name their Hermes keeps them under. */
  billed: modelCommand("billed", z.object({}), billedBotsSchema, (hub) =>
    plansOnly.billedBots(hub),
  ),

  helpers: modelCommand("helpers", z.object({}), z.array(helperModelSchema), async (hub) => {
    const rows = await accounts.helperModels(hub);
    return rows.map((row) => ({
      task: row.task,
      choice: row.provider && row.model ? { service: row.provider, model: row.model } : null,
    }));
  }),

  setHelper: modelCommand(
    "setHelper",
    setHelperInputSchema,
    setModelResultSchema,
    async (hub, { task, choice, confirmed }) => {
      if (!choice) return setModelResult(await accounts.setHelperModel(hub, task, null, confirmed));
      const { row } = await usableService(hub, choice.service);
      if (!row?.models.includes(choice.model)) throw new ModelRefusal("SERVICE_UNKNOWN");
      const pick = { provider: row.slug, model: choice.model };
      return setModelResult(await accounts.setHelperModel(hub, task, pick, confirmed));
    },
  ),

  service: modelCommand(
    "service",
    z.object({ service: serviceIdSchema }),
    serviceDetailSchema,
    async (hub, input) => {
      const found = await accounts.readAccounts(hub);
      const listed = toServices(found).filter((s) => s.id === input.service);
      const [service] = await withEnds(hub, listed);
      if (!service) throw new ModelRefusal("SERVICE_UNKNOWN");
      const [pool, strategy, overage] = await Promise.all([
        accounts.readPool(hub, service.id),
        accounts.readPoolStrategy(hub, service.id),
        service.id === accounts.CLAUDE_PLAN ? accounts.readPlanOverage(hub) : null,
      ]);
      return {
        service,
        credentials: pool.map(toCredential),
        order: ORDER_OF[strategy],
        key: keyOptions(found).find((k) => k.service === service.id) ?? null,
        signIn: signInOptions(found).find((s) => s.id === service.id) ?? null,
        terminal: terminalSignIns(found).find((s) => s.id === service.id) ?? null,
        overage,
      };
    },
  ),

  setPlanOverage: modelCommand(
    "setPlanOverage",
    setPlanOverageInputSchema,
    okSchema,
    async (hub, input) => {
      // Going on past the plan is billed, which the operating policy rules out.
      if (input.overage === "keepGoing" && (await plansOnly.readPlansOnly(hub)))
        throw new ModelRefusal("SERVICE_UNKNOWN");
      await accounts.setPlanOverage(hub, input.overage);
      return { ok: true };
    },
  ),

  addKey: modelCommand(
    "addKey",
    addKeyInputSchema,
    z.object({ verified: z.boolean() }),
    async (hub, input) => {
      const found = await accounts.readAccounts(hub);
      const provider = accounts.keyProviders(found.env).find((k) => k.provider === input.service);
      if (!provider) throw new ModelRefusal("KEY_UNKNOWN");
      const check = await accounts.checkKey(hub, provider.env, input.value);
      if (!check.ok && check.reachable) throw new ModelRefusal("KEY_REJECTED");
      if (found.env[provider.env]?.is_set) {
        await accounts.addPoolKey(hub, provider.provider, input.value);
        // A Bot made before the service was connected holds no key for it yet.
        await accounts.shareKey(hub, provider.env, input.value, false);
      } else {
        await accounts.saveKey(hub, provider.env, input.value);
      }
      await servicesChanged(hub, provider.provider).catch(() => undefined);
      return { verified: check.ok && check.reachable };
    },
  ),

  removeCredential: modelCommand(
    "removeCredential",
    z.object({ service: serviceIdSchema, id: credentialIdSchema }),
    okSchema,
    async (hub, input) => {
      if (!(await accounts.removePoolEntry(hub, input.service, input.id))) {
        throw new ModelRefusal("CREDENTIAL_UNKNOWN");
      }
      await servicesChanged(hub).catch(() => undefined);
      return { ok: true };
    },
  ),

  setKeyOrder: modelCommand(
    "setKeyOrder",
    z.object({ service: serviceIdSchema, order: keyOrderSchema }),
    okSchema,
    async (hub, input) => {
      await accounts.setPoolStrategy(hub, input.service, STRATEGY_OF[input.order]);
      return { ok: true };
    },
  ),

  setBackups: modelCommand("setBackups", setBackupsInputSchema, okSchema, async (hub, input) => {
    const [found, current, plans] = await Promise.all([
      accounts.readAccounts(hub),
      accounts.readBackups(hub),
      plansOnly.readPlansOnly(hub),
    ]);
    const connected = accounts
      .connectedProviders(found.options)
      .filter((row) => plansOnly.allows(plans, row.slug));
    const seen = new Set<string>();
    const entries: accounts.HermesBackupEntry[] = [];
    for (const choice of input.models) {
      const key = `${choice.service}\u0000${choice.model}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const row = connected.find((p) => p.slug === choice.service);
      const kept = current.entries.find(
        (e) =>
          e.model === choice.model &&
          (e.provider === choice.service || (row?.aliases ?? []).includes(e.provider)),
      );
      if (kept) entries.push(kept);
      else if (row?.models.includes(choice.model)) {
        entries.push({ provider: row.slug, model: choice.model });
      } else throw new ModelRefusal("SERVICE_UNKNOWN");
    }
    const waitSeconds = input.waitOutShortLimits ? current.waitSeconds || SHORT_LIMIT_SECONDS : 0;
    await accounts.setBackups(hub, entries, waitSeconds);
    return { ok: true };
  }),

  disconnect: modelCommand(
    "disconnect",
    z.object({ service: serviceIdSchema }),
    okSchema,
    async (hub, input) => {
      const { found, row } = await connectedService(hub, input.service);
      if (!row) throw new ModelRefusal("SERVICE_UNKNOWN");
      const link = accounts.linkOf(row, found);
      if (link.kind === "account" && link.removable) await accounts.signOut(hub, link.provider);
      else if (link.kind === "server") await accounts.removeEndpoint(hub, link.endpoint.id);
      else if (link.kind === "key") await accounts.removeKey(hub, link.env);
      else throw new ModelRefusal("SERVICE_UNKNOWN");
      await servicesChanged(hub);
      return { ok: true };
    },
  ),

  signInStart: modelCommand(
    "signInStart",
    z.object({ provider: signInProviderIdSchema }),
    signInStartSchema,
    async (hub, input, scope) => {
      try {
        const choices = signInOptions(await accounts.readAccounts(hub));
        if (!choices.some((choice) => choice.id === input.provider))
          throw new ModelRefusal("SIGN_IN_DISABLED");
        const started = toSignInStart(await accounts.startSignIn(hub, input.provider));
        scope.signal.throwIfAborted();
        const session = randomUUID();
        challenges(hub).set(session, {
          principal: scope.principal,
          provider: input.provider,
          session: started.session,
          expires: started.expiresAt.getTime(),
        });
        return { ...started, session };
      } catch (error) {
        if (accounts.isDeviceLoginDisabled(error)) throw new ModelRefusal("SIGN_IN_DISABLED");
        if (error instanceof HermesApiError) throw new ModelRefusal("SIGN_IN_UNAVAILABLE");
        throw error;
      }
    },
  ),

  signInPoll: modelCommand(
    "signInPoll",
    z.object({ provider: signInProviderIdSchema, session: signInSessionSchema }),
    z.object({ state: signInStateSchema }),
    async (hub, input, scope) => {
      const flow = challenge(hub, scope.principal, input);
      if (!flow) return { state: "expired" as const };
      if (flow.approved) {
        await flow.approved;
        return { state: "approved" as const };
      }
      const state = await accounts.pollSignIn(
        hub,
        input.provider,
        flow.session,
        SIGN_IN_WAIT_SECONDS,
      );
      scope.signal.throwIfAborted();
      if (challenge(hub, scope.principal, input) !== flow) return { state: "expired" as const };
      if (state === "approved" || flow.approved) {
        await approve(hub, flow);
        return { state: "approved" as const };
      }
      if (flow.submitting) return { state: "pending" as const };
      if (state !== "pending") challenges(hub).delete(input.session);
      return { state };
    },
  ),

  signInSubmit: modelCommand(
    "signInSubmit",
    signInSubmitInputSchema,
    okSchema,
    async (hub, input, scope) => {
      const flow = challenge(hub, scope.principal, input);
      if (!flow || flow.submitting || flow.approved)
        throw new ModelRefusal("SIGN_IN_CODE_REJECTED");
      flow.submitting = true;
      try {
        const ok = await accounts.submitSignIn(hub, input.provider, flow.session, input.code);
        scope.signal.throwIfAborted();
        if (!ok || challenge(hub, scope.principal, input) !== flow)
          throw new ModelRefusal("SIGN_IN_CODE_REJECTED");
        await approve(hub, flow);
        return { ok: true };
      } finally {
        flow.submitting = false;
      }
    },
  ),

  signInCancel: modelCommand(
    "signInCancel",
    z.object({ session: signInSessionSchema }),
    okSchema,
    async (hub, input, scope) => {
      const flow = challenge(hub, scope.principal, input);
      if (!flow || flow.approved) return { ok: false };
      challenges(hub).delete(input.session);
      await accounts.cancelSignIn(hub, flow.session);
      return { ok: true };
    },
  ),

  probeServer: modelCommand(
    "probeServer",
    probeServerInputSchema,
    serverFoundSchema,
    async (hub, input) => {
      const probe = await accounts.probeServer(hub, input.address, input.apiKey || undefined);
      if (!probe.ok) {
        const refusal = (
          {
            address: "SERVER_ADDRESS",
            unreachable: "SERVER_UNREACHABLE",
            needsKey: "SERVER_NEEDS_KEY",
            keyRejected: "SERVER_KEY_REJECTED",
            notModels: "SERVER_NOT_MODELS",
            noModels: "SERVER_NO_MODELS",
          } as const
        )[probe.problem];
        throw new ModelRefusal(refusal);
      }
      return {
        baseUrl: probe.baseUrl,
        name: accounts.serverName(probe.baseUrl),
        host: hostOf(probe.baseUrl),
        models: probe.models,
        private: isPrivateUrl(probe.baseUrl),
      };
    },
  ),

  saveServer: modelCommand("saveServer", saveServerInputSchema, okSchema, async (hub, input) => {
    const probe = await accounts.probeServer(hub, input.baseUrl, input.apiKey || undefined);
    if (!probe.ok) throw new ModelRefusal("SERVER_UNREACHABLE");
    if (!probe.models.includes(input.model)) throw new ModelRefusal("SERVER_NO_MODELS");
    const found = await accounts.readAccounts(hub);
    const saved = found.endpoints.find((e) => e.base_url === probe.baseUrl);
    await accounts.saveEndpoint(hub, {
      id:
        saved?.id ??
        accounts.endpointId(
          probe.baseUrl,
          found.endpoints.map((e) => e.id),
        ),
      name: saved?.name ?? accounts.serverName(probe.baseUrl),
      baseUrl: probe.baseUrl,
      model: input.model,
      models: probe.models,
      apiKey: input.apiKey || undefined,
      makeDefault: defaultModelOf(found.options) === null,
    });
    if (input.apiKey) await accounts.reloadKeys(hub);
    await plansOnly.refreshPlansOnly(hub);
    return { ok: true };
  }),

  setPictures: modelCommand(
    "setPictures",
    z.object({ on: z.boolean() }),
    okSchema,
    async (hub, input) => {
      const pictures = await accounts.readPictures(hub, "default");
      if (input.on && pictures.via === null) throw new ModelRefusal("PICTURES_UNAVAILABLE");
      // The main Bot first: if Hermes refuses it, no other Bot has changed.
      await accounts.setPictures(hub, "default", input.on);
      const others = (await hub.listBots()).filter((bot) => bot.name !== "default");
      for (const bot of others) {
        await accounts.setPictures(hub, bot.name, input.on);
      }
      return { ok: true };
    },
  ),
};
