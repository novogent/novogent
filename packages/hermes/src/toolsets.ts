import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";
import { checkTools, switchInRoutines, toolInstall } from "./tool-check";

/**
 * A profile's toolsets over the Hermes HTTP API (`/api/tools/toolsets*`): every toolset the
 * profile can switch, on or off for the platform it is configured on (`platform_toolsets.cli`,
 * which the gateway's Bot Chat reads), and whether its service has the keys it needs.
 */

type Api = Pick<HermesApi, "request">;

export interface HermesToolset {
  /** The toolset key (`web`, `terminal`, a plugin's own key). */
  name: string;
  /** Hermes's English title and description, for a toolset Novogent has no words of its own for. */
  label: string;
  description: string;
  enabled: boolean;
  /** Its provider has the credentials it needs. */
  configured: boolean;
  /** Whether it can run where the Bot lives; null when that cannot be judged. */
  runs: boolean | null;
  /** The tools it brings, by their technical names. */
  tools: string[];
}

const toolsetRowSchema = z.object({
  name: z.string().min(1),
  label: z.string(),
  description: z.string(),
  enabled: z.boolean(),
  configured: z.boolean(),
  tools: z.array(z.string()),
});

const toggleSchema = z.object({
  ok: z.literal(true),
  enabled: z.boolean(),
  post_setup_started: z.string().nullish(),
});

export async function listToolsets(api: HermesApi, profile: string): Promise<HermesToolset[]> {
  const [rows, { runs }] = await Promise.all([
    api.request("GET", "/api/tools/toolsets", { profile, schema: z.array(toolsetRowSchema) }),
    checkTools(api, profile),
  ]);
  return rows.map((row) => ({
    ...row,
    description: row.description.trim(),
    runs: runs[row.name] ?? null,
  }));
}

const suppressedSchema = z.object({
  agent: z
    .object({ disabled_toolsets: z.union([z.string(), z.array(z.coerce.string())]).nullish() })
    .nullish(),
});

/**
 * Hermes gives `kanban` to a Bot working on a card and then takes away what the suppression list
 * names, so a Bot with it listed could not finish a card. Channels leave it off by default.
 */
const NEVER_SUPPRESSED = new Set(["kanban"]);

/** The names in `agent.disabled_toolsets`, which `hermes config set` may store as "['web']". */
function suppressedNames(raw: string | string[] | null | undefined): string[] {
  if (typeof raw !== "string") return raw ?? [];
  if (raw.trim().startsWith("[")) {
    try {
      return z.array(z.coerce.string()).parse(JSON.parse(raw.replaceAll("'", '"')));
    } catch {
      // Not a list: Hermes reads it as one name.
    }
  }
  return raw.trim() ? [raw] : [];
}

/**
 * Adds a toolset to `agent.disabled_toolsets`, which Hermes applies last on every platform. It
 * takes away tools, not names, so a toolset sharing a tool with another that is on stays out, and
 * one with no tools of its own (`stt`) has nothing to take away.
 */
async function suppressToolset(api: Api, profile: string, name: string): Promise<void> {
  if (NEVER_SUPPRESSED.has(name)) return;
  const [rows, config] = await Promise.all([
    api.request("GET", "/api/tools/toolsets", { profile, schema: z.array(toolsetRowSchema) }),
    api.request("GET", "/api/config", { profile, schema: suppressedSchema }),
  ]);
  const tools = new Set(rows.find((row) => row.name === name)?.tools);
  const shared = rows.some(
    (row) => row.name !== name && row.enabled && row.tools.some((tool) => tools.has(tool)),
  );
  const names = suppressedNames(config.agent?.disabled_toolsets);
  if (tools.size === 0 || shared || names.some((each) => each.trim() === name)) return;
  await api.request("PUT", "/api/config", {
    profile,
    body: { config: { agent: { disabled_toolsets: [...names, name] } } },
    schema: z.object({ ok: z.literal(true) }),
  });
}

/** The switch running on each profile: two at once would each write the suppression list they read. */
const switching = new WeakMap<Api, Map<string, Promise<unknown>>>();

/**
 * Turns a toolset on or off for this profile, off meaning everywhere the Bot works: its chats,
 * messaging channels, routines and webhooks, on its chats and its routines. The switch itself writes
 * `platform_toolsets.cli` only, so the routines' list follows it.
 * Off suppresses the toolset first, so a failure in between leaves it off, as the list then shows
 * it; on needs no second write, because Hermes's switch also takes the toolset off the suppression
 * list. `setupStarted` is true when turning it on started Hermes's background install of what its
 * provider needs.
 */
export async function setToolsetEnabled(
  api: Api,
  profile: string,
  name: string,
  enabled: boolean,
): Promise<{ enabled: boolean; setupStarted: boolean }> {
  const running = switching.get(api) ?? new Map<string, Promise<unknown>>();
  switching.set(api, running);
  const run = async () => {
    if (!enabled) await suppressToolset(api, profile, name);
    const result = await api.request("PUT", `/api/tools/toolsets/${encodeURIComponent(name)}`, {
      profile,
      body: { enabled },
      schema: toggleSchema,
    });
    await switchInRoutines(api, profile, name, enabled);
    return { enabled: result.enabled, setupStarted: Boolean(result.post_setup_started) };
  };
  const mine = (running.get(profile) ?? Promise.resolve()).then(run, run);
  running.set(profile, mine);
  return mine;
}

// A toolset whose tools call a service (web search, a cloud browser, video) needs one chosen and,
// for most, its keys. Hermes serves the choice per profile (`hermes_cli/web_routers/tools.py`):
// `config` lists services, `provider` picks one, `env` writes its values (only variables a service
// names) and `post-setup` starts its install. Which value is a secret is `GET /api/env`'s mark.

const envVarSchema = z.object({
  key: z.string().min(1),
  prompt: z.string().nullish(),
  url: z.string().nullish(),
  default: z.string().nullish(),
  is_set: z.boolean(),
});
const providerSchema = z.object({
  name: z.string().min(1),
  tag: z.string().nullish(),
  env_vars: z.array(envVarSchema),
  post_setup: z.string().nullish(),
  is_active: z.boolean(),
  status: z.string(),
});
const toolsetConfigSchema = z.object({ providers: z.array(providerSchema) });
const passwordsSchema = z.record(z.string(), z.object({ is_password: z.boolean().nullish() }));

/**
 * Where a service stands: `ready` to use, `values` waiting for its keys or settings, `install`
 * waiting for Hermes's one-time install, `elsewhere` waiting for a sign-in or step Novogent does
 * not make (a subscription's account, a vendor's browser login).
 */
export type ServiceState = "ready" | "values" | "install" | "elsewhere";

/** One value a service reads, by the variable Hermes keeps it under; never its value. */
export interface ServiceField {
  key: string;
  /** Hermes's English words for it. */
  label: string;
  /** Where to get it, when Hermes names a web address. */
  url: string | null;
  /** The value Hermes uses when none is given. */
  placeholder: string | null;
  set: boolean;
  /** Hermes marks it a password, or does not know it; only a person gives it. */
  secret: boolean;
}

export interface ToolsetService {
  /** Hermes's name for it, which also picks it. */
  name: string;
  /** Hermes's English line on it. */
  about: string;
  state: ServiceState;
  /** In use now. */
  chosen: boolean;
  fields: ServiceField[];
  /** Hermes's install step, for `install`. */
  install: string | null;
}

export interface ToolsetSetup {
  name: string;
  on: boolean;
  /** Hermes counts its service as having what it needs. */
  ready: boolean;
  /** Hermes's services for it, in Hermes's order; none for a toolset that has no choice. */
  services: ToolsetService[];
}

const STATES: Record<string, ServiceState> = {
  ready: "ready",
  needs_keys: "values",
  needs_setup: "install",
  needs_auth: "elsewhere",
};

const webAddress = (text: string | null | undefined): string | null => {
  const url = text ? URL.parse(text) : null;
  return url && (url.protocol === "https:" || url.protocol === "http:") ? url.href : null;
};

function stateOf(row: z.infer<typeof providerSchema>): ServiceState {
  const state = STATES[row.status] ?? "elsewhere";
  // A step Hermes cannot start from its routes (a plugin's own engine) is not Novogent's to make.
  return state === "install" && !row.post_setup ? "elsewhere" : state;
}

/** A toolset's services, what each needs and which is in use, for one profile. */
export async function readToolsetSetup(
  api: Api,
  profile: string,
  name: string,
): Promise<ToolsetSetup> {
  const [rows, passwords] = await Promise.all([
    api.request("GET", "/api/tools/toolsets", { profile, schema: z.array(toolsetRowSchema) }),
    api.request("GET", "/api/env", { profile, schema: passwordsSchema }),
  ]);
  const row = rows.find((each) => each.name === name);
  if (!row) throw new ToolsetUnknown();
  const config = await api.request(
    "GET",
    `/api/tools/toolsets/${encodeURIComponent(name)}/config`,
    { profile, schema: toolsetConfigSchema },
  );
  return {
    name,
    on: row.enabled,
    ready: row.configured,
    services: config.providers.map((provider) => ({
      name: provider.name,
      about: provider.tag?.trim() ?? "",
      state: stateOf(provider),
      chosen: provider.is_active,
      fields: provider.env_vars.map((field) => ({
        key: field.key,
        label: field.prompt?.trim() || field.key,
        url: webAddress(field.url),
        placeholder: field.default?.trim() || null,
        set: field.is_set,
        secret: passwords[field.key]?.is_password !== false,
      })),
      install: provider.post_setup ?? null,
    })),
  };
}

/** How a toolset stands where the Bot lives, once its service is chosen or it was turned on. */
export interface ToolsetStanding {
  /** Its service has what it needs and it can run: the Bot can use it once it is on. */
  ready: boolean;
  /** Hermes installs its program now. */
  settingUp: boolean;
  /** What keeps it from working, in English, when that is known. */
  why: string | null;
}

/** Judges a toolset just read by the checks of the machine and the state of its install. */
export async function toolsetStanding(
  api: Api,
  profile: string,
  setup: ToolsetSetup,
): Promise<ToolsetStanding> {
  const [{ runs, why }, install] = await Promise.all([
    checkTools(api, profile, setup.name),
    toolInstall(api, profile),
  ]);
  const chosen = setup.services.find((service) => service.chosen);
  // A tool's check can pass before its program is there: Hermes only looks for the browser's driver.
  const uninstalled = chosen?.state === "install";
  if (setup.ready && runs[setup.name] !== false && !uninstalled)
    return { ready: true, settingUp: false, why: null };
  if (install === "running") return { ready: false, settingUp: true, why: null };
  const failed = install === "failed" ? "The last install on this server failed." : null;
  const waits = uninstalled ? `The program of ${chosen.name} is not installed.` : null;
  return {
    ready: false,
    settingUp: false,
    why: [why ?? waits, failed].filter(Boolean).join(" ") || null,
  };
}

/** The keys among `keys` that only a person gives for `service`: secrets, and any it does not read. */
export function secretKeys(
  setup: ToolsetSetup,
  service: string,
  keys: readonly string[],
): string[] {
  const fields = setup.services.find((each) => each.name === service)?.fields ?? [];
  const open = new Set(fields.filter((field) => !field.secret).map((field) => field.key));
  return keys.filter((key) => !open.has(key));
}

/** The profile has no toolset by that name. */
export class ToolsetUnknown extends Error {
  constructor() {
    super("No such toolset");
    this.name = "ToolsetUnknown";
  }
}

/** The toolset has no service by that name. */
export class ServiceUnknown extends Error {
  constructor() {
    super("No such service for this toolset");
    this.name = "ServiceUnknown";
  }
}

/** The service needs a sign-in or step Novogent does not make. */
export class ServiceElsewhere extends Error {
  constructor() {
    super("This service is set up outside Novogent");
    this.name = "ServiceElsewhere";
  }
}

/** Values the service does not read, by key. */
export class ServiceValueUnknown extends Error {
  constructor(readonly keys: string[]) {
    super(`The service reads no ${keys.join(", ")}`);
    this.name = "ServiceValueUnknown";
  }
}

/** Hermes refused a value; `detail` is its words, which may quote what was sent. */
export class ServiceValueRefused extends Error {
  constructor(readonly detail: string) {
    super("Hermes refused a value");
    this.name = "ServiceValueRefused";
  }
}

/**
 * Sets a toolset's service up for one profile, from a `setup` just read: writes its values to the
 * profile's own store (never logged or returned), picks it, starts its install when it needs one
 * and turns the toolset on when `turnOn`. Answers how the toolset stands afterwards; `settingUp`
 * when an install runs on in the background.
 */
export async function setUpToolset(
  api: Api,
  profile: string,
  setup: ToolsetSetup,
  choice: {
    service: string;
    values: Readonly<Record<string, string>>;
    turnOn: boolean;
    /** Saved values removed before the new ones are written. */
    forget?: readonly string[];
  },
): Promise<{ on: boolean; ready: boolean; settingUp: boolean }> {
  const service = setup.services.find((each) => each.name === choice.service);
  if (!service) throw new ServiceUnknown();
  if (service.state === "elsewhere") throw new ServiceElsewhere();
  const keys = Object.keys(choice.values);
  const unknown = keys.filter((key) => !service.fields.some((field) => field.key === key));
  if (unknown.length > 0) throw new ServiceValueUnknown(unknown);
  const path = `/api/tools/toolsets/${encodeURIComponent(setup.name)}`;
  for (const key of choice.forget ?? [])
    await api
      .request("DELETE", "/api/env", { profile, body: { key }, schema: z.unknown() })
      .catch((error: unknown) => {
        if (!(error instanceof HermesApiError && error.status === 404)) throw error;
      });
  if (keys.length > 0) {
    try {
      await api.request("PUT", `${path}/env`, {
        profile,
        body: { env: choice.values },
        schema: z.unknown(),
      });
    } catch (error) {
      if (error instanceof HermesApiError && error.status === 400)
        throw new ServiceValueRefused(error.reason);
      throw error;
    }
  }
  await api.request("PUT", `${path}/provider`, {
    profile,
    body: { provider: service.name },
    schema: z.unknown(),
  });
  let settingUp = false;
  if (service.state === "install" && service.install) {
    await api.request("POST", `${path}/post-setup`, {
      profile,
      body: { key: service.install },
      schema: z.unknown(),
    });
    settingUp = true;
  }
  if (choice.turnOn && !setup.on) {
    const result = await setToolsetEnabled(api, profile, setup.name, true);
    settingUp ||= result.setupStarted;
  }
  const rows = await api.request("GET", "/api/tools/toolsets", {
    profile,
    schema: z.array(toolsetRowSchema),
  });
  const after = rows.find((each) => each.name === setup.name);
  return {
    on: after?.enabled ?? setup.on,
    ready: after?.configured ?? false,
    settingUp,
  };
}
