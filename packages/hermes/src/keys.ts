import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";

// The keys a Bot holds are Hermes's own credential store for its profile (`<profile home>/.env`),
// read and written through `/api/env?profile=` (`hermes_cli/web_routers/config_env.py` at the
// installed version). Hermes answers with each key's name and whether it is set, never its value.
// Only secrets are listed: a messaging channel's keys belong to its Messaging page, and Hermes's own
// settings (`HERMES_*`) and plain values are not keys a person replaces.
//
// A Bot's commands (its terminal, code it runs, a routine's script) get a stripped environment. A
// key reaches them only when its name is in the profile's `terminal.env_passthrough`
// (user-guide/security.md, "Environment Variable Passthrough"), which Hermes refuses for its own
// provider credentials. A key a person adds by name is stored and put on that list together.

const rowSchema = z.object({
  is_set: z.boolean(),
  is_password: z.boolean().nullish(),
  description: z.string().nullish(),
  provider_label: z.string().nullish(),
  channel_managed: z.boolean().nullish(),
});
/** What the keys read of a Bot's settings: the keys its commands may read, and its connections'. */
const settingsSchema = z.object({
  terminal: z.object({ env_passthrough: z.array(z.string()).nullish() }).nullish(),
  mcp_servers: z.record(z.string(), z.unknown()).nullish(),
});
const envSchema = z.record(z.string(), rowSchema);

type Api = Pick<HermesApi, "request">;

/** One key a Bot holds: its name, what it opens, and never its value. */
export interface BotKey {
  /** The variable Hermes keeps it under, such as `MCP_NOTES_API_KEY`. */
  name: string;
  /** The Bot's connection (its MCP server) this key opens, when one does. */
  connection: string | null;
  /** The provider Hermes names for it, such as a model service. */
  provider: string | null;
  description: string;
  /** Whether the commands the Bot runs can read it. */
  commands: boolean;
}

/** A name a person may give a new key: an upper-case variable name. */
export const OWN_KEY_NAME = /^[A-Z][A-Z0-9_]{2,63}$/;

// Names that would change how Hermes, a shell or a runtime behaves instead of holding a secret.
const RESERVED_NAME =
  /^(HERMES|NOVOGENT|MCP|TERMINAL|BUZZ|LD|DYLD|XDG|LC|SSH|GIT|NPM|NODE|PYTHON|DOCKER)_|^(PATH|HOME|USER|SHELL|LANG|TERM|TMPDIR|PWD|IFS|ENV|BASH_ENV|EDITOR|DISPLAY|HOSTNAME|LOGNAME|MAIL|[A-Z]+_PROXY)$/;

/**
 * Names that say where a service's key is sent (`OPENROUTER_BASE_URL`), which Hermes reads without
 * listing them. An address that is itself a secret (`DATABASE_URL`) is an ordinary key.
 */
const KEY_ADDRESS =
  /_(?:(?:BASE|API|SERVER|HTTP|INFERENCE|RELAY|GATEWAY|PORTAL|CDP)_UR[LI]|API_BASE|ENDPOINT|HOST|HOMESERVER|SERVER|DOMAIN)$/;

/**
 * The Bot's settings as its config file holds them. Hermes's merged view fills every `${NAME}`
 * with the key's value, so it would hand Novogent the secrets and hide which key a connection names.
 */
const settings = (api: Api, profile: string) =>
  api.request("GET", "/api/config", {
    profile,
    query: { include_defaults: false },
    schema: settingsSchema,
  });

async function passthrough(api: Api, profile: string): Promise<string[]> {
  return (await settings(api, profile)).terminal?.env_passthrough ?? [];
}

/** Hermes merges a config write but replaces a list, so the whole list is sent. */
async function writePassthrough(api: Api, profile: string, names: string[]): Promise<void> {
  await api.request("PUT", "/api/config", {
    profile,
    body: { config: { terminal: { env_passthrough: names } } },
    schema: z.unknown(),
  });
}

/** Hermes fills `${NAME}` and `${env:NAME}` in a server's settings from the Bot's keys (tools/mcp). */
const KEY_REFERENCE = /\$\{\s*(?:env:\s*)?([A-Za-z_][A-Za-z0-9_]*)\s*\}/g;

/** The keys a server's settings name, wherever they sit: its address, headers, command or env. */
function keysNamedIn(value: unknown, into = new Set<string>()): Set<string> {
  if (typeof value === "string")
    for (const [, name] of value.matchAll(KEY_REFERENCE)) if (name) into.add(name);
  if (Array.isArray(value)) for (const each of value) keysNamedIn(each, into);
  else if (value && typeof value === "object")
    for (const each of Object.values(value)) keysNamedIn(each, into);
  return into;
}

/** The keys saved for a Bot, with the connection each one opens. */
export async function botKeys(api: Api, profile: string): Promise<BotKey[]> {
  const [env, saved] = await Promise.all([
    api.request("GET", "/api/env", { profile, schema: envSchema }),
    settings(api, profile),
  ]);
  const readable = saved.terminal?.env_passthrough ?? [];
  const serverOf = new Map<string, string>();
  for (const [server, config] of Object.entries(saved.mcp_servers ?? {}))
    for (const name of keysNamedIn(config)) if (!serverOf.has(name)) serverOf.set(name, server);
  return Object.entries(env)
    .filter(
      ([name, row]) =>
        row.is_set && row.is_password && !row.channel_managed && !name.startsWith("HERMES_"),
    )
    .map(([name, row]) => ({
      name,
      connection: serverOf.get(name) ?? null,
      provider: row.provider_label?.trim() || null,
      description: row.description?.trim() ?? "",
      commands: readable.includes(name),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The name is not one a person may give a key: not a variable name, or one a program reads as a setting. */
export class KeyNameRefused extends Error {
  constructor() {
    super("The name cannot hold a key");
    this.name = "KeyNameRefused";
  }
}

/** Hermes already knows the name: the Bot holds that key, or it belongs to a model, channel or tool. */
export class KeyNameTaken extends Error {
  constructor() {
    super("The name is already in use");
    this.name = "KeyNameTaken";
  }
}

/**
 * Stores a new key under a name the person chose and lets the Bot's commands read it. The value
 * goes to Hermes's credential store and is never logged or returned. `KeyNameRefused` for a name
 * that is no key name or says where another key is sent, `KeyNameTaken` for one Hermes already knows.
 */
export async function addBotKey(
  api: Api,
  profile: string,
  name: string,
  value: string,
): Promise<BotKey> {
  if (!isKeyName(name) || KEY_ADDRESS.test(name)) throw new KeyNameRefused();
  const env = await api.request("GET", "/api/env", { profile, schema: envSchema });
  if (name in env) throw new KeyNameTaken();
  await api.request("PUT", "/api/env", {
    profile,
    body: { key: name, value },
    schema: z.unknown(),
  });
  const readable = await passthrough(api, profile);
  if (!readable.includes(name)) await writePassthrough(api, profile, [...readable, name]);
  return { name, connection: null, provider: null, description: "", commands: true };
}

/** Whether a name can hold a key: a variable name no program reads as its own setting. */
export const isKeyName = (name: string): boolean =>
  OWN_KEY_NAME.test(name) && !RESERVED_NAME.test(name);

/** Which of the names the Bot holds a value under. */
export async function botHasKeys(
  api: Api,
  profile: string,
  names: readonly string[],
): Promise<Set<string>> {
  const env = await api.request("GET", "/api/env", { profile, schema: envSchema });
  return new Set(names.filter((name) => env[name]?.is_set));
}

/**
 * Stores a key under a name something the Bot has installed reads, without letting the Bot's own
 * commands read it. The caller checks that the name is asked for.
 */
export async function saveNamedKey(
  api: Api,
  profile: string,
  name: string,
  value: string,
): Promise<void> {
  if (!isKeyName(name)) throw new KeyNameRefused();
  await api.request("PUT", "/api/env", {
    profile,
    body: { key: name, value },
    schema: z.unknown(),
  });
}

/** The Bot's list does not show this key, so changing it would write some other setting. */
export class KeyNotHeld extends Error {
  constructor() {
    super("The Bot holds no such key");
    this.name = "KeyNotHeld";
  }
}

async function held(api: Api, profile: string, name: string): Promise<BotKey> {
  const key = (await botKeys(api, profile)).find((each) => each.name === name);
  if (!key) throw new KeyNotHeld();
  return key;
}

/**
 * Replaces the value of a key the Bot holds (`KeyNotHeld` for any other name) and returns the key
 * as listed. The value goes to Hermes's credential store and is never logged or returned.
 */
export async function replaceBotKey(
  api: Api,
  profile: string,
  name: string,
  value: string,
): Promise<BotKey> {
  const key = await held(api, profile, name);
  await api.request("PUT", "/api/env", {
    profile,
    body: { key: name, value },
    schema: z.unknown(),
  });
  return key;
}

/**
 * Removes a key the Bot holds (`KeyNotHeld` for any other name) and returns the key as listed, with
 * `removed` false when Hermes had already lost it.
 */
export async function removeBotKey(
  api: Api,
  profile: string,
  name: string,
): Promise<BotKey & { removed: boolean }> {
  const key = await held(api, profile, name);
  try {
    await api.request("DELETE", "/api/env", { profile, body: { key: name }, schema: z.unknown() });
    if (key.commands) {
      const readable = await passthrough(api, profile);
      await writePassthrough(
        api,
        profile,
        readable.filter((each) => each !== name),
      );
    }
    return { ...key, removed: true };
  } catch (error) {
    if (error instanceof HermesApiError && error.status === 404) return { ...key, removed: false };
    throw error;
  }
}
