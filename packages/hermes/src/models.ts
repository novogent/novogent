import { z } from "zod";

import { CONNECTED_ONLY, limitSchema, serviceName, signInExpired } from "./accounts";
import type { HermesApi } from "./api";
import type { HermesHub } from "./hub";
import { assignModel, type ModelWarning } from "./model-warnings";
import { assertProfileName } from "./profile-name";
import { readProfileRow, type ProfileRow } from "./profiles";

// One Bot's model and how hard it thinks. The model list comes from `model.options` on the Bot's own
// connection (served by the shared gateway; it answers for the connection's profile). The model is
// set through the HTTP API (`POST /api/model/set?profile=`), which writes the profile's config and
// asks first about a model it warns of (`model-warnings.ts`); the Bot Chat follows its profile's config, so the
// next turn uses it. The thinking level is the profile's `agent.reasoning_effort` (`config.set`
// "reasoning" at global scope on the Bot's connection, through its Bot Chat).

const optionsSchema = z.object({
  model: z.string().nullish(),
  provider: z.string().nullish(),
  providers: z.array(
    z.object({
      slug: z.string(),
      name: z.string(),
      authenticated: z.boolean().nullish(),
      /** Its plan sign-in expired: Hermes lists it with no models until someone signs in again. */
      reauth_required: z.boolean().nullish(),
      models: z.array(z.string()),
      capabilities: z.record(z.string(), z.object({ reasoning: z.boolean().nullish() })).nullish(),
      /** Per model, as Hermes prints it per million tokens: "$3.00", "free" or "?". */
      pricing: z
        .record(
          z.string(),
          z.object({
            input: z.string().nullish(),
            output: z.string().nullish(),
            /** Reading words again that the service kept from the request before. */
            cache: z.string().nullish(),
            free: z.boolean().nullish(),
          }),
        )
        .nullish(),
      limit: limitSchema.nullish(),
      /** A service with many makers' models: the newest few of each, the rest behind a search. */
      featured_models: z.array(z.string()).nullish(),
    }),
  ),
});
export type BotModelOptions = z.infer<typeof optionsSchema>;
type ModelRow = BotModelOptions["providers"][number];

/** "$3.00" as 3 and "free" as 0; anything else is unknown. */
function dollars(text: string | null | undefined): number | null {
  if (text === "free") return 0;
  const match = /^\$(\d+(?:\.\d+)?)$/.exec(text?.trim() ?? "");
  return match ? Number(match[1]) : null;
}

/** What `model` costs in US dollars per million tokens read and written; null when unlisted. */
export function modelPrice(row: ModelRow, model: string): { input: number; output: number } | null {
  const entry = row.pricing?.[model];
  if (!entry) return null;
  if (entry.free) return { input: 0, output: 0 };
  const input = dollars(entry.input);
  const output = dollars(entry.output);
  return input === null || output === null ? null : { input, output };
}

/** What a model costs in US dollars per million tokens it reads, new or kept from the last request. */
export interface ReadPrice {
  input: number;
  cached: number;
}

/** What the Bot's own model costs to read a chat again; null when its service lists no price. */
export async function readPrice(hub: HermesHub, profile: string): Promise<ReadPrice | null> {
  const { provider, model, providers } = await botModelOptions(hub, profile);
  const entry = model ? providers.find(({ slug }) => slug === provider)?.pricing?.[model] : null;
  const input = dollars(entry?.input);
  const cached = dollars(entry?.cache);
  return input === null || cached === null ? null : { input, cached };
}

/** A model that turns text into numbers for a search; Hermes lists a service's with the rest. */
const EMBEDS = /(?:^|[-_/])embed(?:ding)?s?(?:$|[-_:.])/i;

/** Hermes's mixture-of-agents row combines other models; it is not a model to pick. */
const MIXTURE = "moa";

/**
 * The models a Bot can use now: services the company connected, with at least one model. The Bot's
 * own service stays when its sign-in expired, with the model the Bot is on as its only one, so the
 * Bot's choice still shows; `signInExpired` tells that service apart.
 */
export async function botModelOptions(
  hub: HermesHub,
  profile: string,
  refresh = false,
): Promise<BotModelOptions> {
  assertProfileName(profile);
  const options = await hub
    .bot(profile)
    .call(
      "model.options",
      { ...CONNECTED_ONLY, ...(refresh ? { refresh: true } : {}) },
      optionsSchema,
    );
  return {
    ...options,
    providers: options.providers.flatMap((row) => {
      if (row.slug === MIXTURE) return [];
      const p = { ...row, models: row.models.filter((model) => !EMBEDS.test(model)) };
      if (signInExpired(p))
        return p.slug === options.provider && options.model
          ? [{ ...p, models: [options.model] }]
          : [];
      return p.authenticated !== false && p.models.length > 0 ? [p] : [];
    }),
  };
}

/** Gives a Bot `model` of `provider`. Returns what Hermes warns of first, as `assignModel` does. */
export async function setBotModel(
  hub: HermesHub,
  profile: string,
  pick: { provider: string; model: string },
  confirmed: boolean,
): Promise<ModelWarning[]> {
  assertProfileName(profile);
  return assignModel(hub, profile, { scope: "main", ...pick }, confirmed);
}

const helpersSchema = z.object({
  delegation: z
    .object({
      provider: z.string().nullish(),
      model: z.string().nullish(),
      auto_resume: z.unknown().optional(),
    })
    .nullish()
    .transform((set) => ({
      provider: set?.provider?.trim() ?? "",
      model: set?.model?.trim() ?? "",
      carryOn: set?.auto_resume === true,
    })),
});

/** What the profile's `delegation` config sets for its helpers; an empty field follows the Bot. */
export async function helpersModel(
  hub: Pick<HermesHub, "api">,
  profile: string,
): Promise<{ provider: string; model: string; carryOn: boolean }> {
  assertProfileName(profile);
  const config = await hub.api.request("GET", "/api/config", { profile, schema: helpersSchema });
  return config.delegation;
}

/**
 * Gives the helpers a Bot hands work to their own model, or the Bot's with null. Hermes reads it for
 * each new helper, in running chats too. `/api/model/set` has no scope for it, and `/api/config`
 * warns of no model. An address left beside the two would win over them, so it is emptied.
 */
export async function setHelpersModel(
  hub: Pick<HermesHub, "api">,
  profile: string,
  pick: { provider: string; model: string } | null,
): Promise<void> {
  assertProfileName(profile);
  const wanted = pick ?? { provider: "", model: "" };
  await hub.api.request("PUT", "/api/config", {
    profile,
    body: { config: { delegation: { ...wanted, base_url: "" } } },
    schema: z.object({ ok: z.literal(true) }),
  });
  // Hermes skips a setting an administrator locked without a word.
  const kept = await helpersModel(hub, profile);
  if (kept.provider !== wanted.provider || kept.model !== wanted.model)
    throw new Error("Hermes kept the helpers' model it had");
}

/**
 * Whether Hermes continues a helper of the Bot by itself after a limit or a restart cut it off, at
 * most twice and within six hours. Hermes never continues one a person stopped.
 */
export async function setHelpersCarryOn(
  hub: Pick<HermesHub, "api">,
  profile: string,
  on: boolean,
): Promise<void> {
  assertProfileName(profile);
  await hub.api.request("PUT", "/api/config", {
    profile,
    body: { config: { delegation: { auto_resume: on } } },
    schema: z.object({ ok: z.literal(true) }),
  });
  // Hermes skips a setting an administrator locked without a word.
  if ((await helpersModel(hub, profile)).carryOn !== on)
    throw new Error("Hermes kept what helpers do after a limit");
}

/** The Bot's reasoning effort as Hermes names it ("medium" when unset, "none" when off). */
export async function botEffort(hub: HermesHub, profile: string): Promise<string> {
  const { value } = await hub
    .bot(profile)
    .getConfig("reasoning", z.object({ value: z.string().nullish() }));
  return value || "medium";
}

/** Hermes's effort words that `setBotEffort` sends. */
export type Effort = "low" | "medium" | "high" | "max";

/**
 * Saves the Bot's effort for every chat it has. The shared gateway takes `reasoning` only with a
 * session to apply it to (gateway/session_tui_config.py), so the Bot Chat is named, and
 * `scope: "global"` also writes the profile's `agent.reasoning_effort`.
 */
export async function setBotEffort(hub: HermesHub, profile: string, effort: Effort): Promise<void> {
  const bot = hub.bot(profile);
  await bot.call(
    "config.set",
    { key: "reasoning", value: effort, scope: "global", session_id: await bot.botChatSessionId() },
    z.unknown(),
  );
}

// Pinned models are one list for the whole installation, kept on the main Bot's profile so every
// device shows the same pins: ui_meta['novogent-pins'], each pin `provider::model`.
const PINS_KEY = "novogent-pins";
const pinsSchema = z.array(z.string().regex(/^[^:]+::.+$/));

export async function modelPins(hub: HermesHub): Promise<string[]> {
  const row = await readProfileRow(hub, "default");
  const parsed = pinsSchema.safeParse(row?.ui_meta?.[PINS_KEY]);
  return parsed.success ? [...new Set(parsed.data)] : [];
}

/** The ui_meta record of the pins after `change`, for `configureProfile` on the main profile. */
export function pinsRecord(
  row: ProfileRow | null,
  change: (pins: string[]) => string[],
): Record<string, unknown> {
  const parsed = pinsSchema.safeParse(row?.ui_meta?.[PINS_KEY]);
  const next = change(parsed.success ? [...new Set(parsed.data)] : []);
  return { [PINS_KEY]: next.length ? next : null };
}

// What a Bot cost, per day, from Hermes's own accounting (`GET /api/analytics/usage`). Hermes keys
// each conversation's whole cost to the day it started, so a long-lived Bot Chat counts on its
// first day; routine runs and helpers count on theirs.
const usageSchema = z.object({
  daily: z.array(
    z.object({
      day: z.string(),
      estimated_cost: z.number().nullish(),
      actual_cost: z.number().nullish(),
    }),
  ),
  // Hermes's auxiliary calls (titles, compression, reviews) per task; the daily totals leave them out.
  by_task: z.array(z.object({ estimated_cost: z.number().nullish() })).nullish(),
});

// The same cost per model and billing route from each call's own row (`GET /api/analytics/models`):
// a Bot Chat switched to another model splits between the two, where the usage route files the
// whole conversation under its latest model. Helper calls (titles, reviews) count with their model.
const modelUsageSchema = z.object({
  models: z.array(
    z.object({
      model: z.string().nullish(),
      provider: z.string().nullish(),
      estimated_cost: z.number().nullish(),
      actual_cost: z.number().nullish(),
      api_calls: z.number().nullish(),
    }),
  ),
});

/** A provider's reported cost wins over Hermes's estimate from list prices. */
export const costOf = (row: { estimated_cost?: number | null; actual_cost?: number | null }) =>
  (row.actual_cost ?? 0) > 0 ? (row.actual_cost ?? 0) : (row.estimated_cost ?? 0);

export async function botDailyCosts(
  hub: HermesHub,
  profile: string,
  days: number,
): Promise<{ day: string; estimated: number; actual: number }[]> {
  const usage = await hub.api.request("GET", "/api/analytics/usage", {
    profile,
    query: { days },
    schema: usageSchema,
  });
  return usage.daily.map((row) => ({
    day: row.day,
    estimated: row.estimated_cost ?? 0,
    actual: row.actual_cost ?? 0,
  }));
}

/**
 * A Bot's cost in US dollars as Hermes counts it now, over the analytics route's longest window
 * (a year): per local day a session started, which keeps growing on an old day while that session
 * runs, and the cost per model of the calls those sessions made. `unpriced` counts, per billing
 * service and model, the calls Hermes billed at nothing: a plan that includes them (`openai-codex`)
 * or a model with no price. The service is Hermes's billing provider: a named service's id, but
 * `custom` for every custom endpoint, and empty when Hermes named none. `auxiliary` is what
 * Hermes's auxiliary calls (titles, compression, reviews) cost in the same window, which no day's
 * total includes.
 */
export interface BotUsage {
  byDay: Record<string, number>;
  byModel: Record<string, number>;
  unpriced: Record<string, Record<string, number>>;
  auxiliary: number;
}

export async function botUsage(hub: Pick<HermesHub, "api">, profile: string): Promise<BotUsage> {
  assertProfileName(profile);
  const query = { days: 365 };
  const [usage, perModel] = await Promise.all([
    hub.api.request("GET", "/api/analytics/usage", { profile, query, schema: usageSchema }),
    hub.api.request("GET", "/api/analytics/models", { profile, query, schema: modelUsageSchema }),
  ]);
  const byDay: Record<string, number> = {};
  for (const row of usage.daily) byDay[row.day] = costOf(row);
  const byModel: Record<string, number> = {};
  const unpriced: Record<string, Record<string, number>> = {};
  for (const row of perModel.models) {
    const model = row.model?.trim() ?? "";
    const cost = costOf(row);
    byModel[model] = (byModel[model] ?? 0) + cost;
    // One row per model and billing route, so a priced route never hides a free one.
    const calls = row.api_calls ?? 0;
    if (calls > 0 && cost === 0) {
      const service = (unpriced[row.provider?.trim() ?? ""] ??= {});
      service[model] = (service[model] ?? 0) + calls;
    }
  }
  const auxiliary = (usage.by_task ?? []).reduce((sum, row) => sum + (row.estimated_cost ?? 0), 0);
  return { byDay, byModel, unpriced, auxiliary };
}

const tokenFields = {
  input_tokens: z.number().nullish(),
  output_tokens: z.number().nullish(),
  cache_read_tokens: z.number().nullish(),
  reasoning_tokens: z.number().nullish(),
  estimated_cost: z.number().nullish(),
  actual_cost: z.number().nullish(),
  api_calls: z.number().nullish(),
};
const historyDaysSchema = z.object({
  daily: z.array(z.object({ day: z.string(), ...tokenFields })),
});
const historyRoutesSchema = z.object({
  models: z.array(
    z.object({ model: z.string().nullish(), provider: z.string().nullish(), ...tokenFields }),
  ),
});

/** Tokens a model read and wrote; cache reads and reasoning are counted apart by Hermes. */
export interface UsageTokens {
  input: number;
  output: number;
  cacheRead: number;
  reasoning: number;
}

export interface UsageLine {
  cost: number;
  tokens: UsageTokens;
  calls: number;
}

/** A Bot's usage over the last `days` from Hermes's own accounting. */
export interface UsageHistory {
  /** Per local day a conversation started, as Hermes's usage route files it. */
  days: (UsageLine & { day: string })[];
  /**
   * Per model and billing route, from each call's own row; `service` is Hermes's billing provider:
   * a named service's id, `custom` for every custom endpoint.
   */
  routes: (UsageLine & { model: string; service: string })[];
}

const lineOf = (row: z.infer<z.ZodObject<typeof tokenFields>>): UsageLine => ({
  cost: costOf(row),
  tokens: {
    input: row.input_tokens ?? 0,
    output: row.output_tokens ?? 0,
    cacheRead: row.cache_read_tokens ?? 0,
    reasoning: row.reasoning_tokens ?? 0,
  },
  calls: row.api_calls ?? 0,
});

export async function usageHistory(
  hub: { api: Pick<HermesApi, "request"> },
  profile: string,
  days: number,
): Promise<UsageHistory> {
  assertProfileName(profile);
  const query = { days };
  const [usage, perRoute] = await Promise.all([
    hub.api.request("GET", "/api/analytics/usage", {
      profile,
      query,
      schema: historyDaysSchema,
    }),
    hub.api.request("GET", "/api/analytics/models", {
      profile,
      query,
      schema: historyRoutesSchema,
    }),
  ]);
  return {
    days: usage.daily.map((row) => ({ day: row.day, ...lineOf(row) })),
    routes: perRoute.models.map((row) => ({
      model: row.model?.trim() ?? "",
      service: row.provider?.trim() ?? "",
      ...lineOf(row),
    })),
  };
}

const serviceNamesSchema = z.object({
  providers: z.array(z.object({ slug: z.string(), name: z.string() })),
});

/** Each model service's name as Hermes shows it, by the slug its usage rows carry. */
export async function serviceNames(hub: {
  api: Pick<HermesApi, "request">;
}): Promise<Record<string, string>> {
  const options = await hub.api.request("GET", "/api/model/options", {
    schema: serviceNamesSchema,
  });
  return Object.fromEntries(
    options.providers.map((row) => [row.slug, serviceName(row.slug, row.name)]),
  );
}

const sessionCostSchema = z.object({
  estimated_cost_usd: z.number().nullish(),
  actual_cost_usd: z.number().nullish(),
  /** Hermes's word for the figure: `actual`, `estimated`, `included` (a plan) or `unknown`. */
  cost_status: z.string().nullish(),
});

/** What a session cost in US dollars, and whether the plan it ran on includes it (at $0). */
export interface SessionCost {
  usd: number;
  included: boolean;
}

/**
 * What one stored session cost so far, from Hermes's session store: the provider's own figure when
 * it reported one, else Hermes's estimate, or included in the plan it ran on, which Hermes bills at
 * nothing; null when Hermes knows no price for it. `session.info` carries no cost.
 */
export async function sessionCost(
  hub: Pick<HermesHub, "api">,
  profile: string,
  sessionId: string,
): Promise<SessionCost | null> {
  assertProfileName(profile);
  const row = await hub.api.request("GET", `/api/sessions/${encodeURIComponent(sessionId)}`, {
    profile,
    schema: sessionCostSchema,
  });
  const usd = row.actual_cost_usd ?? row.estimated_cost_usd ?? null;
  // The status is the latest call's; a session that also ran priced keeps its dollars.
  if (row.cost_status === "included" && !(usd && usd > 0)) return { usd: 0, included: true };
  if (row.cost_status === "unknown" && !(usd && usd > 0)) return null;
  return usd === null ? null : { usd, included: false };
}
