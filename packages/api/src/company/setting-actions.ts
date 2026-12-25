import { accounts, hermesSettings, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import {
  settingKeySchema,
  settingValueSchema,
  settingsListSchema,
  settingSetResultSchema,
  settingsWantedSchema,
  type HermesSettingView,
  type SettingGuard,
  type SettingHeld,
  type SettingValue,
} from "../schemas/hermes-settings";

// Every setting of a Bot's Hermes config that no action of its own covers, read and written through
// Hermes's own schema (ADR-006, rung 1: Hermes's API host), so a setting a later Hermes adds is here
// without a change. A guarded setting, one another action owns, and a secret are refused with the
// reason a Bot reads; every change goes to the change log, which undoes it.

/** A setting `set` refuses: one guarded, with why, or one another action owns, by that action's name. */
export type SettingRule =
  | { keys: readonly string[]; guard: SettingGuard; guarded: string }
  | { keys: readonly string[]; owner: string };

/** The fields of a helper job's model that `accounts.setHelper` writes. */
const HELPER_FIELDS = ["provider", "model", "base_url", "api_mode"] as const;

/**
 * What nobody sets here, by whole sections or single settings; a guard wins over an owner. A guard
 * keeps a boundary: the approval rules, the container that holds the Bot's commands, the API host
 * the server runs on. A Bot is held to `BOT_SETTINGS` besides. Reviewed against each new Hermes's
 * settings, as `HERMES_TESTED_VERSION` records.
 */
export const SETTING_RULES: readonly SettingRule[] = [
  {
    keys: ["approvals"],
    guard: "approvals",
    guarded:
      "Hermes's approval rules decide what a Bot runs without asking; the approval mode is part of the operating policy (company.setPolicy).",
  },
  {
    keys: ["command_allowlist"],
    guard: "allowedCommands",
    guarded:
      "a command on it runs without asking; a person adds one by answering the approval it asks for.",
  },
  {
    keys: [
      "terminal.docker_volumes",
      "terminal.docker_extra_args",
      "terminal.docker_run_as_host_user",
    ],
    guard: "container",
    guarded:
      "the Bot's commands would reach more of this machine than the container they run in (computer.setCommandPlace) lets them.",
  },
  {
    keys: ["display.prompt_suggestions"],
    guard: "suggestions",
    guarded:
      "Novogent's chats show no suggested next message, so each one would only cost a request to the Bot's model.",
  },
  {
    keys: ["dashboard"],
    guard: "apiHost",
    guarded:
      "the Novogent server runs this part of Hermes for itself, and its access settings are Novogent's.",
  },
  {
    keys: ["webapp", "gateway.api_port"],
    guard: "remoteAccess",
    guarded:
      "it opens another way into this machine; how people reach the installation is remoteAccess.change.",
  },
  { owner: "models.set", keys: ["model", "model_context_length"] },
  { owner: "models.setThinking", keys: ["agent.reasoning_effort"] },
  { owner: "models.setHelpers", keys: ["delegation.provider", "delegation.model"] },
  {
    owner: "accounts.setHelper",
    keys: accounts.HELPER_TASKS.flatMap((task) =>
      HELPER_FIELDS.map((field) => `auxiliary.${task}.${field}`),
    ),
  },
  { owner: "accounts.setBackups", keys: ["fallback_providers", "fallback"] },
  { owner: "accounts.setKeyOrder", keys: ["credential_pool_strategies"] },
  { owner: "accounts.saveServer", keys: ["providers", "custom_providers"] },
  { owner: "accounts.setPictures", keys: ["image_gen"] },
  { owner: "accounts.signInStart", keys: ["auth"] },
  {
    owner: "abilities.setTool",
    keys: ["toolsets", "platform_toolsets", "agent.disabled_toolsets"],
  },
  {
    owner: "abilities.setPlugin",
    keys: ["plugins.enabled", "plugins.disabled", "plugins.entries"],
  },
  { owner: "memory.connect", keys: ["memory.provider"] },
  {
    owner: "memory.setLearning",
    keys: ["memory.write_approval", "skills.write_approval", "auxiliary.background_review.enabled"],
  },
  { owner: "abilities.setSkill", keys: ["skills.disabled", "skills.auto_load"] },
  {
    keys: ["skills.index_desc_limit"],
    guard: "skillWords",
    guarded:
      "it is how much of each skill's description a Bot reads before it picks one, and Novogent keeps every Bot's list wide enough to say when to use each skill.",
  },
  { owner: "company.joinBot", keys: ["skills.external_dirs"] },
  { owner: "company.setPolicy", keys: ["skills.create_dir", "checkpoints.enabled"] },
  { owner: "computer.setCommandPlace", keys: ["terminal.backend"] },
  { owner: "computer.setBrowserOnScreen", keys: ["browser.headed", "bot_desktop.auto_start"] },
  {
    owner: "messaging.savePlatform",
    keys: [
      "discord",
      "slack",
      "telegram",
      "matrix",
      "mattermost",
      "whatsapp",
      "platforms",
      "group_sessions_per_user",
      "unauthorized_dm_behavior",
    ],
  },
  { owner: "voice.setUp", keys: ["tts", "stt"] },
  { owner: "voice.choose", keys: ["voice.voice_chat_mode"] },
  { owner: "connections.connect", keys: ["mcp_servers"] },
  { owner: "routines.update", keys: ["cron"] },
  { owner: "bots.setBusyInput", keys: ["display.busy_input_mode"] },
  { owner: "groups.setup", keys: ["hosted_rooms"] },
  { owner: "passwords.setSource", keys: ["secrets", "vault"] },
];

/**
 * The only settings a Bot sets, by whole sections or single settings: how much it reads, keeps and
 * shows, and how long it works. Add one only when no value of it runs a program, names an address
 * or a path, lets anyone in, or loosens what holds a Bot; Hermes's schema tells none of that.
 */
export const BOT_SETTINGS: readonly string[] = [
  "timezone",
  "compression",
  "prompt_caching",
  "tool_output",
  "display",
  "streaming",
  "human_delay",
  "goals",
  "loops",
  "vision",
  "context.memory_trim",
  "context_file_max_chars",
  "context_file_read_timeout",
  "file_read_max_chars",
  "memory.memory_char_limit",
  "memory.user_char_limit",
  "memory.nudge_interval",
  "agent.max_turns",
  "agent.budget_warning_ratio",
  "agent.run_budget_seconds",
  "agent.gateway_timeout",
  "agent.gateway_timeout_warning",
  "agent.gateway_notify_interval",
  "agent.api_max_retries",
  "agent.service_tier",
  "agent.fast_auto_seconds",
  "agent.text_verbosity",
  "agent.image_input_mode",
  "agent.audio_input_mode",
  "agent.video_input_mode",
  "agent.verify_on_stop",
  "agent.verify_guidance",
  "agent.max_verify_nudges",
  "agent.clarify_timeout",
  "browser.inactivity_timeout",
  "browser.command_timeout",
  "browser.dialog_policy",
  "browser.dialog_timeout_s",
  "terminal.timeout",
  "web.extract_char_limit",
  "web.cache_enabled",
  "web.cache_ttl_minutes",
  "checkpoints.max_snapshots",
  "checkpoints.max_total_size_mb",
  "checkpoints.max_file_size_mb",
  "checkpoints.retention_days",
  "delegation.max_iterations",
  "delegation.max_summary_chars",
  "delegation.child_timeout_seconds",
  "delegation.max_concurrent_children",
  "delegation.reasoning_effort",
  "curator.enabled",
  "curator.interval_hours",
  "curator.stale_after_days",
  "curator.archive_after_days",
  "auxiliary.title_generation.enabled",
  "auxiliary.title_generation.language",
  "kanban.failure_limit",
  "kanban.max_in_progress",
  "kanban.max_in_progress_per_profile",
  "tools.tool_search",
];

// The last part of a key that holds a secret, names the variable that holds one, or lists
// environment values; Hermes keeps an UPPER_SNAKE name in the profile's .env, not in config.yaml.
const SECRET_PART =
  /^(api_key|password|password_hash|secret|client_secret|token|access_token|key_env)$|_(token|key)_env$/;
const ENVIRONMENT_PART =
  /^(env|env_passthrough|client_env_passthrough|docker_forward_env|docker_env)$/;
const ENVIRONMENT_NAME = /^[A-Z][A-Z0-9_]*$/;

export const isSecretSetting = (key: string): boolean => {
  return key
    .split(".")
    .some(
      (part) =>
        SECRET_PART.test(part) || ENVIRONMENT_PART.test(part) || ENVIRONMENT_NAME.test(part),
    );
};

const covers = (rule: SettingRule, key: string) =>
  rule.keys.some((keys) => hermesSettings.settingWithin(key, keys));

/** Whether a guard keeps the setting as it is, whoever asks. */
export const isGuarded = (key: string): boolean =>
  SETTING_RULES.some((rule) => "guarded" in rule && covers(rule, key));

/** Who sets a setting: a person, or a Bot, which `BOT_SETTINGS` holds to a list. */
const settingActor = z.enum(["person", "bot"]);
export type SettingActor = z.infer<typeof settingActor>;

/** What holds `key` back from `set` for `actor`, with the words a Bot reads; null when `set` takes it. */
function heldBack(key: string, actor: SettingActor): { held: SettingHeld; refused: string } | null {
  const guard = SETTING_RULES.find((rule) => "guarded" in rule && covers(rule, key));
  if (guard && "guarded" in guard)
    return {
      held: { by: "guard", guard: guard.guard },
      refused: `${key} is guarded: ${guard.guarded}`,
    };
  const owned = SETTING_RULES.find((rule) => "owner" in rule && covers(rule, key));
  if (owned && "owner" in owned)
    return {
      held: { by: "action", action: owned.owner },
      refused: `${key} belongs to ${owned.owner}; change it with that action.`,
    };
  if (isSecretSetting(key))
    return {
      held: { by: "secret" },
      refused:
        `${key} holds a secret or an environment value: save it with the action that owns it ` +
        "(passwords.addKey for a key the Bot's commands read), asking the person with request_secret.",
    };
  if (
    actor === "bot" &&
    !BOT_SETTINGS.some((allowed) => hermesSettings.settingWithin(key, allowed))
  )
    return {
      held: { by: "bot" },
      refused:
        `${key} is not a Bot's to change, whoever asked: it can decide what a Bot runs, reaches or ` +
        "lets in. Look for an action that covers what the person wants, or a page under the Bot's " +
        "page or Settings in Novogent. If there is none, say that Novogent does not change it.",
    };
  return null;
}

/** Why `set` refuses `key` for `actor`, naming what changes it instead; null when `set` takes it. */
export const settingRefusal = (key: string, actor: SettingActor): string | null =>
  heldBack(key, actor)?.refused ?? null;

/** Why `set` refuses a setting whose value is no single value: its change could not be undone. */
const shapeRefusal = (key: string) => `${key} cannot be restored by this action.`;

/** The most choices a listed setting shows; a longer list (time zones) is left to Hermes's check. */
const OPTIONS_SHOWN = 40;

/** The most settings a search lists. */
const SEARCH_SHOWN = 40;

/** The settings asked for and how many a search found; a key or description holds every word. */
function wanted(
  settings: hermesSettings.HermesSetting[],
  { within, keys, search }: z.infer<typeof settingsWantedSchema>,
): { found: number; listed: hermesSettings.HermesSetting[] } {
  let listed: hermesSettings.HermesSetting[] = [];
  if (within) listed = settings.filter((each) => hermesSettings.settingWithin(each.key, within));
  else if (keys)
    listed = keys.flatMap((key) => settings.find((setting) => setting.key === key) ?? []);
  else if (search) {
    const words = search.toLowerCase().split(/\s+/);
    listed = settings.filter(({ key, description }) => {
      const text = `${key} ${key.replaceAll(/[._]/g, " ")} ${description}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
    return { found: listed.length, listed: listed.slice(0, SEARCH_SHOWN) };
  }
  return { found: listed.length, listed };
}

function view(setting: hermesSettings.HermesSetting, actor: SettingActor): HermesSettingView {
  const options =
    setting.options && setting.options.length <= OPTIONS_SHOWN ? setting.options : null;
  const value = settingValueSchema.safeParse(setting.value);
  const back =
    heldBack(setting.key, actor) ??
    (value.success ? null : { held: { by: "shape" as const }, refused: shapeRefusal(setting.key) });
  const secret = isSecretSetting(setting.key);
  return {
    key: setting.key,
    type: setting.type,
    description: setting.description,
    category: setting.category,
    options,
    value: secret ? null : (value.data ?? null),
    standard: secret ? null : (settingValueSchema.safeParse(setting.standard).data ?? null),
    refused: back?.refused ?? null,
    held: back?.held ?? null,
  };
}

export const settingAction = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("list"),
    actor: settingActor,
    ...settingsWantedSchema.shape,
  }),
  z.strictObject({
    op: z.literal("set"),
    actor: settingActor,
    key: settingKeySchema,
    value: settingValueSchema,
    /**
     * Puts back the value a repair took out, which Hermes finds fault with, so no check of a new
     * value holds for it. The change log alone supplies it, and only a person brings it back.
     */
    restores: z.literal(true).optional(),
  }),
]);
export type SettingAction = z.infer<typeof settingAction>;
export const settingResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("list"), list: settingsListSchema }),
  z.strictObject({
    op: z.literal("set"),
    change: settingSetResultSchema.extend({
      before: settingValueSchema,
      after: settingValueSchema,
    }),
  }),
  z.strictObject({ op: z.literal("refused"), reason: z.string().max(4096) }),
]);

export async function applySetting(
  hub: HermesHub,
  profile: string,
  action: SettingAction,
): Promise<z.output<typeof settingResult>> {
  if (action.op === "set") {
    if (action.restores) return restoreSetting(hub, profile, action);
    const reason = settingRefusal(action.key, action.actor);
    if (reason) return { op: "refused", reason };
  }
  const settings = await hermesSettings.readSettings(hub.api, profile);
  if (action.op === "list") {
    const counts = new Map<string, number>();
    for (const { key } of settings) {
      const section = key.split(".")[0] ?? key;
      counts.set(section, (counts.get(section) ?? 0) + 1);
    }
    const { found, listed } = wanted(settings, action);
    return {
      op: "list",
      list: {
        sections: [...counts].map(([name, count]) => ({ name, count })),
        settings: listed.map((each) => view(each, action.actor)),
        found,
      },
    };
  }
  const { key, value } = action;
  const setting = settings.find((each) => each.key === key);
  if (!setting)
    return {
      op: "refused",
      reason: `Hermes has no setting ${key}; hermesSettings.list names them.`,
    };
  const problem = hermesSettings.valueProblem(setting, value);
  if (problem) return { op: "refused", reason: `${key} ${problem}.` };
  if (!settingValueSchema.safeParse(setting.value).success)
    return { op: "refused", reason: shapeRefusal(key) };
  return written(hub, profile, key, value);
}

/** Writes the value and says what it replaced, or passes on why Hermes did not take it. */
async function written(
  hub: HermesHub,
  profile: string,
  key: string,
  value: SettingValue,
): Promise<z.output<typeof settingResult>> {
  try {
    const { before, after, changed } = await hermesSettings.writeSetting(
      hub.api,
      profile,
      key,
      value,
    );
    return settingResult.parse({
      op: "set",
      change: {
        key,
        // A section's defaults stand where a repair took a wrong value out; they are no single value.
        before: settingValueSchema.safeParse(before).data ?? null,
        after,
        changed,
        applies: hermesSettings.appliesWhen(key),
      },
    });
  } catch (error) {
    if (error instanceof hermesSettings.SettingRefused)
      return { op: "refused", reason: `Hermes refused ${key}: ${error.reason}` };
    throw error;
  }
}

async function restoreSetting(
  hub: HermesHub,
  profile: string,
  { actor, key, value }: Extract<SettingAction, { op: "set" }>,
): Promise<z.output<typeof settingResult>> {
  if (actor !== "person" || isSecretSetting(key))
    return { op: "refused", reason: `Only a person puts back what a repair took out of ${key}.` };
  return written(hub, profile, key, value);
}
