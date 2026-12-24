import { z } from "zod";

import type { HermesHub } from "./hub";

// When a Bot answers on a messaging platform, read and written over the HTTP API host. A platform's
// adapter reads these from its profile's config.yaml (`platforms.<id>.extra`), and most of them let
// a variable in the profile's `.env` win over it, so a write also removes that variable. Two of the
// rules are the gateway's own: it reads them from the main profile alone, for every profile it
// serves, and only when it starts.

/** What happens when somebody the Bot does not know writes to it alone. */
export const STRANGER_RULES = ["pair", "decline", "ignore"] as const;
export type StrangerRule = (typeof STRANGER_RULES)[number];

/**
 * The rules a platform has. A missing one the platform does not have; null is one that a variable
 * in the profile's `.env` sets, whose value Hermes does not show.
 */
export interface ChannelRules {
  /** In a shared channel the Bot answers only what mentions it. */
  mention?: boolean | null;
  /** Channels where it answers everything all the same, by the platform's own ids. */
  free?: string[] | null;
  /** The only channels it answers in; empty for all of them. */
  allowed?: string[] | null;
  /** A channel's people share one conversation. One rule for every Bot and platform of this Hermes. */
  together?: boolean;
  /** One rule for every Bot this Hermes has on the platform. */
  strangers?: StrangerRule;
}
export type ChannelRule = keyof ChannelRules;

export interface RuleChange {
  rule: ChannelRule;
  before: ChannelRules[ChannelRule] | null;
  after: ChannelRules[ChannelRule];
}

interface Setting {
  key: string;
  env: string;
}
interface PlatformRules {
  /** `onlyMentions`: Hermes's own default. */
  mention?: Setting & { onlyMentions: boolean };
  free?: Setting;
  allowed?: Setting;
  /** The variable that has to be set before the platform's groups reach the Bot at all. */
  groupsNeed?: string;
  /** `silencedBy`: the list of allowed people that, once set, makes Hermes ignore everyone else. */
  strangers?: { silencedBy?: string; unset?: StrangerRule };
}

const mention = (prefix: string, onlyMentions: boolean) => ({
  key: "require_mention",
  env: `${prefix}_REQUIRE_MENTION`,
  onlyMentions,
});

/**
 * What each platform's adapter honours at Hermes 1.1.0 (`plugins/platforms/<id>/adapter.py`).
 * Left out on purpose: WhatsApp's groups, which its adapter drops while its group policy is the
 * default; and strangers on Discord, Matrix, Buzz and LINE, whose adapters drop them by themselves.
 */
const RULES: Readonly<Record<string, PlatformRules>> = {
  telegram: {
    mention: mention("TELEGRAM", false),
    free: { key: "free_response_chats", env: "TELEGRAM_FREE_RESPONSE_CHATS" },
    allowed: { key: "allowed_chats", env: "TELEGRAM_ALLOWED_CHATS" },
    strangers: { silencedBy: "TELEGRAM_ALLOWED_USERS" },
  },
  discord: {
    mention: mention("DISCORD", true),
    free: { key: "free_response_channels", env: "DISCORD_FREE_RESPONSE_CHANNELS" },
    allowed: { key: "allowed_channels", env: "DISCORD_ALLOWED_CHANNELS" },
  },
  slack: {
    mention: mention("SLACK", true),
    free: { key: "free_response_channels", env: "SLACK_FREE_RESPONSE_CHANNELS" },
    allowed: { key: "allowed_channels", env: "SLACK_ALLOWED_CHANNELS" },
    strangers: { silencedBy: "SLACK_ALLOWED_USERS" },
  },
  mattermost: {
    mention: mention("MATTERMOST", true),
    free: { key: "free_response_channels", env: "MATTERMOST_FREE_RESPONSE_CHANNELS" },
    allowed: { key: "allowed_channels", env: "MATTERMOST_ALLOWED_CHANNELS" },
    strangers: { silencedBy: "MATTERMOST_ALLOWED_USERS" },
  },
  matrix: {
    mention: mention("MATRIX", true),
    free: { key: "free_response_rooms", env: "MATRIX_FREE_RESPONSE_ROOMS" },
    allowed: { key: "allowed_rooms", env: "MATRIX_ALLOWED_ROOMS" },
  },
  buzz: { mention: mention("BUZZ", true) },
  signal: {
    mention: mention("SIGNAL", false),
    groupsNeed: "SIGNAL_GROUP_ALLOWED_USERS",
    strangers: { silencedBy: "SIGNAL_ALLOWED_USERS" },
  },
  teams: { mention: mention("TEAMS", false), strangers: {} },
  photon: { mention: mention("PHOTON", false), strangers: {} },
  bluebubbles: {
    mention: mention("BLUEBUBBLES", false),
    strangers: { silencedBy: "BLUEBUBBLES_ALLOWED_USERS" },
  },
  whatsapp: { strangers: { silencedBy: "WHATSAPP_ALLOWED_USERS" } },
  sms: { strangers: { silencedBy: "SMS_ALLOWED_USERS" } },
  google_chat: { strangers: {} },
  email: { strangers: { unset: "ignore" } },
};

/** The gateway runs under this profile and reads its own rules there. */
const GATEWAY = "default";
const TOGETHER = "group_sessions_per_user";
const STRANGERS = "unauthorized_dm_behavior";
const EVERY_ALLOWED = "GATEWAY_ALLOWED_USERS";

/** The variables behind a platform's rules, which its form of raw settings leaves out. */
export const ruleVariables = (platform: string): string[] => {
  const { mention: said, free, allowed } = RULES[platform] ?? {};
  return [said, free, allowed].flatMap((setting) => (setting ? [setting.env] : []));
};

/** The rules the gateway reads when it starts, for every profile it serves. */
export const isGatewayRule = (rule: string): boolean => rule === "together" || rule === "strangers";

const block = z.record(z.string(), z.unknown()).nullish().catch(null);
const configSchema = z.looseObject({
  platforms: z.record(z.string(), z.unknown()).nullish().catch(null),
});
type Config = z.infer<typeof configSchema>;
const envSchema = z.record(z.string(), z.looseObject({ is_set: z.boolean() }));

/** What the adapter reads: the platform's own block at the top level, under `platforms` and its `extra`. */
function settingsOf(config: Config, platform: string): Record<string, unknown> {
  const read = [config[platform], config.platforms?.[platform]].map((each) => block.parse(each));
  return Object.assign({}, ...read.flatMap((each) => [each ?? {}, block.parse(each?.extra) ?? {}]));
}

const yes = (value: unknown): boolean =>
  typeof value === "string"
    ? ["true", "1", "yes", "on"].includes(value.trim().toLowerCase())
    : value === true || value === 1;

/** Hermes keeps a list as one, as a line with commas, or as a list written out as JSON. */
function listed(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((each) => String(each).trim()).filter(Boolean);
  const text = typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
  if (text.startsWith("["))
    try {
      const inner: unknown = JSON.parse(text);
      if (Array.isArray(inner)) return listed(inner);
    } catch {
      // Hermes reads a broken one as a line with commas, too.
    }
  return text
    .split(",")
    .map((each) => each.trim())
    .filter(Boolean);
}

/** The rules each of `platforms` has for the profile, as Hermes follows them. */
export async function readRules(
  hub: HermesHub,
  profile: string,
  platforms: readonly string[],
): Promise<Record<string, ChannelRules>> {
  const known = platforms.filter((platform) => RULES[platform]);
  if (known.length === 0) return {};
  const configOf = (of: string) =>
    hub.api.request("GET", "/api/config", { profile: of, schema: configSchema });
  const [own, env, main] = await Promise.all([
    configOf(profile),
    hub.api.request("GET", "/api/env", { profile, schema: envSchema }),
    profile === GATEWAY ? null : configOf(GATEWAY),
  ]);
  const gateway = main ?? own;
  const isSet = (name: string | undefined) => name !== undefined && env[name]?.is_set === true;
  return Object.fromEntries(
    known.map((platform) => {
      const spec = RULES[platform] ?? {};
      const saved = settingsOf(own, platform);
      const rules: ChannelRules = {};
      if (spec.mention && (!spec.groupsNeed || isSet(spec.groupsNeed))) {
        const { key, env: name, onlyMentions } = spec.mention;
        rules.mention = isSet(name) ? null : saved[key] == null ? onlyMentions : yes(saved[key]);
        rules.together = gateway[TOGETHER] != null && !yes(gateway[TOGETHER]);
      }
      if (spec.free) rules.free = isSet(spec.free.env) ? null : listed(saved[spec.free.key]);
      if (spec.allowed)
        rules.allowed = isSet(spec.allowed.env) ? null : listed(saved[spec.allowed.key]);
      if (spec.strangers) {
        const { silencedBy, unset } = spec.strangers;
        const chosen = STRANGER_RULES.find(
          (each) => each === settingsOf(gateway, platform)[STRANGERS],
        );
        const silent = isSet(silencedBy) || isSet(EVERY_ALLOWED);
        rules.strangers = chosen ?? unset ?? (silent ? "ignore" : "pair");
      }
      return [platform, rules];
    }),
  );
}

/** The platform has no such rule, so there is nothing to change. */
export class NoSuchRule extends Error {
  override name = "NoSuchRule";
}

/**
 * Writes a platform's rules and answers what changed. The adapter has them once the platform's card
 * is saved after this (`messaging.savePlatform`); `isGatewayRule`s wait for the gateway's restart.
 */
export async function writeRules(
  hub: HermesHub,
  profile: string,
  platform: string,
  rules: ChannelRules,
): Promise<RuleChange[]> {
  const spec = RULES[platform] ?? {};
  const now = (await readRules(hub, profile, [platform]))[platform] ?? {};
  const changes = Object.entries(rules).flatMap(([name, after]) => {
    const rule = z.enum(["mention", "free", "allowed", "together", "strangers"]).parse(name);
    if (after == null) return [];
    if (now[rule] === undefined) throw new NoSuchRule(`${platform} has no rule ${rule}`);
    return JSON.stringify(now[rule]) === JSON.stringify(after)
      ? []
      : [{ rule, before: now[rule], after }];
  });
  const extra: Record<string, unknown> = {};
  const shared: Record<string, unknown> = {};
  const variables: string[] = [];
  for (const { rule, before, after } of changes) {
    if (rule === "together") shared[TOGETHER] = !after;
    else if (rule === "strangers")
      shared.platforms = { [platform]: { extra: { [STRANGERS]: after } } };
    else {
      const setting = spec[rule];
      if (!setting) continue;
      extra[setting.key] = after;
      if (before === null) variables.push(setting.env);
    }
  }
  const put = (of: string, config: Record<string, unknown>) =>
    hub.api.request("PUT", "/api/config", {
      profile: of,
      body: { config },
      schema: z.object({ ok: z.literal(true) }),
    });
  if (Object.keys(extra).length > 0) await put(profile, { platforms: { [platform]: { extra } } });
  for (const key of variables)
    await hub.api.request("DELETE", "/api/env", {
      profile,
      body: { key },
      schema: z.unknown(),
    });
  if (Object.keys(shared).length > 0) await put(GATEWAY, shared);
  return changes;
}
