import { execFile } from "node:child_process";
import { isDeepStrictEqual, promisify } from "node:util";

import { parse as parseYaml } from "yaml";
import { z } from "zod";

import { HermesApiError, type HermesApi } from "./api";
import type { HermesHub } from "./hub";
import { hermesProcessEnv } from "./install";
import { assertProfileName } from "./profile-name";

// Every setting of a profile's config.yaml as Hermes's own API host serves it at 1.0.5
// (`hermes_cli/web_routers/config_env.py`): `GET /api/config/schema` names each one by its dotted
// key with a type, a description and a category, `GET /api/config?profile=` holds the values with
// Hermes's defaults filled in, and `PUT /api/config?profile=` deep-merges a partial config into the
// profile's file, replacing a list whole. Hermes builds the schema from its own defaults, so a
// setting a later Hermes adds is listed here with no change to Novogent.

const fieldSchema = z.object({
  type: z.string().min(1),
  description: z.string().nullish(),
  category: z.string().nullish(),
  options: z.array(z.string()).nullish(),
  clearable: z.boolean().nullish(),
});
const schemaResponse = z.object({ fields: z.record(z.string(), fieldSchema) });
const configResponse = z.record(z.string(), z.unknown());
const savedSchema = z.object({ ok: z.literal(true) });

type Api = Pick<HermesApi, "request">;

/** One setting of a Bot's Hermes config, with its value as the Bot runs with it. */
export interface HermesSetting {
  /** The dotted key, such as `compression.threshold`. */
  key: string;
  /**
   * Hermes's type: `boolean`, `number`, `string`, `list`, `select` (one of `options`), or `any`
   * where Hermes's default is empty, so its schema's `string` names no real type.
   */
  type: string;
  /** Hermes's English words for it; for most settings the key spelled out. */
  description: string;
  /** Hermes's own grouping, such as `agent` or `display`. */
  category: string;
  /** The values a `select` takes; null for every other type. */
  options: string[] | null;
  /** Whether a `select` also takes the empty value. */
  clearable: boolean;
  /** The value from the Bot's config.yaml, or Hermes's default when the file has none. */
  value: unknown;
  /** Hermes's own default. */
  standard: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The path of `key` in `config`. A YAML key may itself hold a dot (`resource_attributes` holds
 * `service.name`), so at each level the longest run of segments the object holds is one step.
 */
function pathIn(config: unknown, key: string): string[] {
  const parts = key.split(".");
  const path: string[] = [];
  let node = config;
  let at = 0;
  while (at < parts.length) {
    let end = parts.length;
    while (end > at + 1 && !(isRecord(node) && Object.hasOwn(node, parts.slice(at, end).join("."))))
      end -= 1;
    const step = parts.slice(at, end).join(".");
    path.push(step);
    node = isRecord(node) ? node[step] : undefined;
    at = end;
  }
  return path;
}

function valueAt(config: unknown, path: readonly string[]): unknown {
  let node = config;
  for (const step of path) node = isRecord(node) ? node[step] : undefined;
  return node ?? null;
}

const nested = (path: readonly string[], value: unknown): unknown =>
  path.reduceRight<unknown>((inner, step) => ({ [step]: inner }), value);

const readConfig = (api: Api, profile: string) =>
  api.request("GET", "/api/config", { profile, schema: configResponse });

/** Every setting Hermes's schema names, with the Bot's value of each, in Hermes's order. */
export async function readSettings(api: Api, profile: string): Promise<HermesSetting[]> {
  assertProfileName(profile);
  const [schema, config, defaults] = await Promise.all([
    api.request("GET", "/api/config/schema", { profile, schema: schemaResponse }),
    readConfig(api, profile),
    api.request("GET", "/api/config/defaults", { schema: configResponse }),
  ]);
  return Object.entries(schema.fields).map(([key, field]) => {
    const standard = valueAt(defaults, pathIn(defaults, key));
    // Hermes infers `string` for a setting whose default is empty (`_infer_type(None)`).
    const untyped = field.type === "string" && standard === null;
    return {
      key,
      type: untyped ? "any" : field.type,
      description: field.description?.trim() ?? "",
      category: field.category?.trim() || "general",
      options: field.type === "select" ? (field.options ?? []) : null,
      clearable: field.clearable === true,
      value: valueAt(config, pathIn(config, key)),
      standard,
    };
  });
}

/** A setting's value in the Bot's config and Hermes's own default; null where there is none. */
export interface SettingValues {
  value: unknown;
  standard: unknown;
}

/** The values of single keys, also of whole sections and of keys Hermes's schema does not name. */
export async function readValues(
  api: Api,
  profile: string,
  keys: readonly string[],
): Promise<Map<string, SettingValues>> {
  assertProfileName(profile);
  const [config, defaults] = await Promise.all([
    readConfig(api, profile),
    api.request("GET", "/api/config/defaults", { schema: configResponse }),
  ]);
  return new Map(
    keys.map((key) => [
      key,
      {
        value: valueAt(config, pathIn(config, key)),
        standard: valueAt(defaults, pathIn(defaults, key)),
      },
    ]),
  );
}

/** The list a text holds in YAML (`["a", "b"]`); null when it holds anything but plain entries. */
export function listIn(text: string): (string | number | boolean)[] | null {
  try {
    return z.array(z.union([z.string(), z.number(), z.boolean()])).parse(parseYaml(text));
  } catch {
    return null;
  }
}

/** The most choices a refusal names; a longer list is counted instead. */
const OPTIONS_NAMED = 12;

/**
 * Why `value` does not fit the setting's type in Hermes's schema, in words a Bot reads; null when
 * it fits, or when the schema names no type Novogent knows and Hermes's own write decides.
 */
export function valueProblem(setting: HermesSetting, value: unknown): string | null {
  switch (setting.type) {
    case "boolean":
      return typeof value === "boolean" ? null : "takes true or false";
    case "number":
      return typeof value === "number" && Number.isFinite(value) ? null : "takes a number";
    case "string":
      return typeof value === "string" ? null : "takes text";
    case "list":
      return Array.isArray(value) ? null : "takes a list";
    case "any":
      return value === null || ["string", "number", "boolean"].includes(typeof value)
        ? null
        : "takes text, a number, true or false";
    case "select": {
      const options = setting.options ?? [];
      const fits =
        typeof value === "string" &&
        (options.includes(value) || (value === "" && setting.clearable));
      if (fits) return null;
      return options.length > OPTIONS_NAMED
        ? `takes one of the ${options.length} values Hermes lists for it`
        : `takes one of: ${options.map((option) => JSON.stringify(option)).join(", ")}`;
    }
    default:
      return null;
  }
}

/** When a changed setting takes effect: with the Bot's next message, its next session, or a messaging restart. */
export type SettingApplies = "now" | "nextSession" | "messagingRestart";

// What Hermes's configuration guide (user-guide/configuration.mdx at 1.0.5) says for a setting: a
// running gateway rebuilds the agent for `model.context_length` and every `compression.*` key on
// the next message, and reads `streaming.*`, `webapp.*`, `gateway.api_port` and
// `gateway.sessiondb_loop_guard` only when it starts. Every other setting is read when a session starts.
const APPLIES: readonly { keys: string; applies: SettingApplies }[] = [
  { keys: "compression", applies: "now" },
  { keys: "model_context_length", applies: "now" },
  { keys: "streaming", applies: "messagingRestart" },
  { keys: "webapp", applies: "messagingRestart" },
  { keys: "gateway.api_port", applies: "messagingRestart" },
  { keys: "gateway.sessiondb_loop_guard", applies: "messagingRestart" },
  // Hermes reads its clock's zone once per process.
  { keys: "timezone", applies: "messagingRestart" },
];

/** Whether `key` is `keys` or a setting inside it. */
export const settingWithin = (key: string, keys: string): boolean =>
  key === keys || key.startsWith(`${keys}.`);

export function appliesWhen(key: string): SettingApplies {
  return APPLIES.find((entry) => settingWithin(key, entry.keys))?.applies ?? "nextSession";
}

/** Hermes did not take the value; `reason` is its own words, or that it kept the value it had. */
export class SettingRefused extends Error {
  override name = "SettingRefused";
  constructor(readonly reason: string) {
    super(`Hermes refused the setting: ${reason}`);
  }
}

function reasonOf(detail: unknown): string {
  const inner = isRecord(detail) ? detail.detail : detail;
  if (typeof inner === "string" && inner.trim()) return inner.trim();
  return "Hermes did not take this value";
}

/**
 * Writes one setting of a Bot's config and returns its value before and after, as Hermes holds it,
 * and whether they differ; nothing is written when the setting already has the value. Hermes's own
 * refusal (a managed install, a value its check rejects) and a locked setting it skips without a
 * word are a `SettingRefused`.
 */
export async function writeSetting(
  api: Api,
  profile: string,
  key: string,
  value: unknown,
): Promise<{ before: unknown; after: unknown; changed: boolean }> {
  assertProfileName(profile);
  const config = await readConfig(api, profile);
  const path = pathIn(config, key);
  const before = valueAt(config, path);
  if (isDeepStrictEqual(before, value)) return { before, after: before, changed: false };
  try {
    await api.request("PUT", "/api/config", {
      profile,
      body: { config: nested(path, value) },
      schema: savedSchema,
    });
  } catch (error) {
    // 404 is a profile Hermes does not have; the caller answers that as a missing Bot.
    if (error instanceof HermesApiError && error.status >= 400 && error.status < 500)
      throw error.status === 404 ? error : new SettingRefused(reasonOf(error.detail));
    throw error;
  }
  const after = valueAt(await readConfig(api, profile), path);
  if (!isDeepStrictEqual(after, value) && isDeepStrictEqual(after, before))
    throw new SettingRefused("Hermes kept the value it had; an administrator may have locked it");
  return { before, after, changed: !isDeepStrictEqual(after, before) };
}

const run = promisify(execFile);
const CLEAR_TIMEOUT_MS = 60_000;

/**
 * Takes one key out of a Bot's config, so Hermes's default counts again. The API host only adds and
 * changes keys (its `unset` takes entries of a few blocks), so this is `hermes config unset`.
 */
export async function clearSetting(
  hub: Pick<HermesHub, "api" | "install">,
  profile: string,
  key: string,
): Promise<{ before: unknown; after: unknown; changed: boolean }> {
  assertProfileName(profile);
  const read = async () => {
    const config = await readConfig(hub.api, profile);
    return valueAt(config, pathIn(config, key));
  };
  const before = await read();
  await run(hub.install.bin, ["-p", profile, "config", "unset", key], {
    env: hermesProcessEnv(hub.install),
    timeout: CLEAR_TIMEOUT_MS,
    maxBuffer: 1 << 20,
  });
  const after = await read();
  return { before, after, changed: !isDeepStrictEqual(after, before) };
}
