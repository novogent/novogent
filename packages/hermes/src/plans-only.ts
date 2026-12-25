import { readFile } from "node:fs/promises";

import { z } from "zod";

import {
  CLAUDE_PLAN,
  connectedProviders,
  everyBot,
  helperModels,
  HELPER_TASKS,
  isPrivateHost,
  linkOf,
  readAccounts,
  readBackups,
  readPlanOverage,
  serviceName,
  setBackups,
  setHelperModel,
  setPlanOverage,
  writeEveryBot,
  type HermesAccounts,
  type HermesBackupEntry,
  type HermesModelProvider,
} from "./accounts";
import { companyFilePath, writeCompanyFile } from "./company";
import type { HermesHub } from "./hub";
import { assertProfileName } from "./profile-name";

// "Only use services that a plan covers" on one Hermes. Hermes has no such setting: it bills a call
// on whatever service a Bot, a backup or a helper job names. So the services a plan covers stand in a
// file, by which the plugin refuses every other request of a turn (hermes-plugin/plans_only.py).
// Helper jobs pass no hook that could refuse, so they and the backups are written to name plans only.

const FILE = "plans-only.json";

/** Accounts that sign in, and yet charge each call to a balance. */
const CHARGES_EACH_CALL = new Set(["openrouter", "nous"]);

const pickSchema = z.object({ provider: z.string(), model: z.string() });
const stateSchema = z.object({
  /** Every name Hermes has for a service that costs nothing per call. */
  services: z.array(z.string()),
  /** The addresses of the company's own model servers. */
  addresses: z.array(z.string()),
  /** What the switch took out of the settings, which switching it off puts back. */
  before: z.object({
    backups: z.array(pickSchema.catchall(z.unknown())),
    helpers: z.array(z.object({ task: z.enum(HELPER_TASKS), pick: pickSchema.nullable() })),
    keepsGoing: z.boolean(),
  }),
  /** The model the helper jobs were put on; null when no plan offers one. */
  helper: pickSchema.nullable(),
});
export type PlansOnly = z.infer<typeof stateSchema>;

const okSchema = z.object({ ok: z.literal(true) });

const privateAddress = (url: unknown): url is string => {
  try {
    return typeof url === "string" && isPrivateHost(new URL(url).hostname);
  } catch {
    return false;
  }
};

/** Whether calls to a connected service are billed one by one, rather than covered by a plan. */
export function billsPerCall(row: HermesModelProvider, accounts: HermesAccounts): boolean {
  if (CHARGES_EACH_CALL.has(row.slug)) return true;
  // Hermes may not list Claude Code's own sign-in, so its plan is known by name.
  if (row.slug === CLAUDE_PLAN) return false;
  const link = linkOf(row, accounts);
  if (link.kind === "server") return !privateAddress(link.endpoint.base_url);
  return link.kind !== "account" && link.kind !== "local";
}

/** The switch on this Hermes, or null while it is off. */
export async function readPlansOnly(hub: HermesHub): Promise<PlansOnly | null> {
  try {
    const text = await readFile(companyFilePath(hub, FILE), "utf8");
    return stateSchema.nullable().catch(null).parse(JSON.parse(text));
  } catch {
    return null;
  }
}

/** Whether the switch lets a Bot think with `service`; every service passes while it is off. */
export const allows = (state: PlansOnly | null, service: string): boolean =>
  state === null || state.services.includes(service);

const same = (a: HermesBackupEntry, b: HermesBackupEntry) =>
  a.provider === b.provider && a.model === b.model;

/**
 * Lets Bots use only the services a plan covers, or every connected one again. Asked again while it
 * is on, it reads the services afresh, for one connected or removed since. The plugin's file comes
 * first, so nothing is billed while the settings are still being written.
 */
export async function setPlansOnly(hub: HermesHub, on: boolean): Promise<void> {
  const stored = await readPlansOnly(hub);
  if (!on) {
    if (stored) await putBack(hub, stored);
    return;
  }
  const [found, backups, helpers, overage] = await Promise.all([
    readAccounts(hub),
    readBackups(hub),
    helperModels(hub),
    readPlanOverage(hub),
  ]);
  const plans = connectedProviders(found.options).filter((row) => !billsPerCall(row, found));
  const services = plans.flatMap((row) => [row.slug, ...(row.aliases ?? [])]);
  const covered = (entry: HermesBackupEntry) =>
    typeof entry.base_url === "string"
      ? privateAddress(entry.base_url)
      : services.includes(entry.provider ?? "");
  const main = plans.find((row) => row.is_current) ?? plans.find((row) => row.models.length > 0);
  const model = main?.is_current ? found.options.model : main?.models[0];
  // The model the helper jobs are on by now stays the one named, or switching off would not know it.
  const kept = stored?.helper && services.includes(stored.helper.provider) ? stored.helper : null;
  const state: PlansOnly = {
    services,
    addresses: found.endpoints.map((each) => each.base_url).filter(privateAddress),
    before: stored?.before ?? {
      backups: backups.entries,
      helpers: helpers.map(({ task, provider, model: chosen }) => ({
        task,
        pick: provider && chosen ? { provider, model: chosen } : null,
      })),
      keepsGoing: overage === "keepGoing",
    },
    helper: kept ?? (main && model ? { provider: main.slug, model } : null),
  };
  await writeCompanyFile(hub, FILE, `${JSON.stringify(state)}\n`);
  if (!backups.entries.every(covered))
    await setBackups(hub, backups.entries.filter(covered), backups.waitSeconds);
  if (overage === "keepGoing") await setPlanOverage(hub, "stop");
  // An automatic helper job may leave the plan for a service with a key, so each gets a plan's model.
  if (state.helper)
    for (const { task, provider } of helpers)
      if (!provider || !services.includes(provider))
        await setHelperModel(hub, task, state.helper, true);
  await writeEveryBot(hub, { auxiliary: { free_only: true } });
}

async function putBack(hub: HermesHub, state: PlansOnly): Promise<void> {
  const { backups, helpers, keepsGoing } = state.before;
  const now = await readBackups(hub);
  const taken = backups.filter((entry) => !now.entries.some((each) => same(each, entry)));
  if (taken.length > 0) {
    // The old order stands unless somebody changed the list since.
    const left = backups.filter((entry) => !taken.includes(entry));
    const untouched =
      left.length === now.entries.length &&
      left.every((entry, at) => same(entry, now.entries[at] ?? {}));
    await setBackups(hub, untouched ? backups : [...now.entries, ...taken], now.waitSeconds);
  }
  const chosen = await helperModels(hub);
  for (const { task, pick } of helpers) {
    const current = chosen.find((each) => each.task === task);
    const ours =
      current?.provider === state.helper?.provider && current?.model === state.helper?.model;
    if (state.helper && ours) await setHelperModel(hub, task, pick, true);
  }
  if (keepsGoing) await setPlanOverage(hub, "keepGoing");
  await writeEveryBot(hub, { auxiliary: { free_only: false } });
  // Last, so a step that failed above can be tried again.
  await writeCompanyFile(hub, FILE, "null\n");
}

/** Reads the services again after one was connected or removed, while the switch is on. */
export async function refreshPlansOnly(hub: HermesHub): Promise<void> {
  if (await readPlansOnly(hub)) await setPlansOnly(hub, true);
}

/** Gives a new Bot the part of the switch that stands in each Bot's own settings. */
export async function followPlansOnly(hub: HermesHub, profile: string): Promise<void> {
  assertProfileName(profile);
  if (!(await readPlansOnly(hub))) return;
  await hub.api.request("PUT", "/api/config", {
    profile,
    body: { config: { auxiliary: { free_only: true } } },
    schema: okSchema,
  });
}

const ownModelSchema = z.object({
  model: z
    .union([
      z.string(),
      z.object({ provider: z.string().nullish(), default: z.string().nullish() }),
    ])
    .nullish(),
});

/** The Bots whose own model is billed per call, by profile. */
export async function billedBots(
  hub: HermesHub,
): Promise<{ profile: string; service: string; model: string }[]> {
  const [found, profiles] = await Promise.all([readAccounts(hub), everyBot(hub)]);
  const rows = connectedProviders(found.options);
  const settings = await Promise.all(
    profiles.map((profile) =>
      hub.api.request("GET", "/api/config", { profile, schema: ownModelSchema }),
    ),
  );
  return profiles.flatMap((profile, at) => {
    const own = settings[at]?.model;
    if (!own || typeof own === "string" || !own.provider) return [];
    const { provider } = own;
    const row = rows.find(
      (each) => each.slug === provider || (each.aliases ?? []).includes(provider),
    );
    if (!row || !billsPerCall(row, found)) return [];
    return [{ profile, service: serviceName(row.slug, row.name), model: own.default ?? "" }];
  });
}
