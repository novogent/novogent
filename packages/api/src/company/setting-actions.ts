import { accounts, hermesSettings, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import {
  settingKeySchema,
  settingValueSchema,
  settingsListSchema,
  settingSetResultSchema,
  type HermesSettingView,
} from "../schemas/hermes-settings";

// Every setting of a Bot's Hermes config that no action of its own covers, read and written through
// Hermes's own schema (ADR-006, rung 1: Hermes's API host), so a setting a later Hermes adds is here
// without a change. A guarded setting, one another action owns, and a secret are refused with the
// reason a Bot reads; every change goes to the change log, which undoes it.

/** A setting `set` refuses: one guarded, with why, or one another action owns, by that action's name. */
export type SettingRule =
  | { keys: readonly string[]; guarded: string }
  | { keys: readonly string[]; owner: string };

/** The fields of a helper job's model that `accounts.setHelper` writes. */
const HELPER_FIELDS = ["provider", "model", "base_url", "api_mode"] as const;

/**
 * Each rule names whole sections or single settings by dotted key; a guard wins over an owner.
 * A guard keeps only a boundary someone else set: Hermes asks a person before its agent changes the
 * approval rules, a container holds the Bot's commands, and the server runs on its API host. A Bot
 * reaches every other setting through `hermes config set`, so it stays open here, recorded and undone.
 * Reviewed against each new Hermes's settings, as `hermesSettings.RULES_REVIEWED_AT` records.
 */
export const SETTING_RULES: readonly SettingRule[] = [
  {
    keys: ["approvals"],
    guarded:
      "Hermes's approval rules decide what a Bot runs without asking; the approval mode is part of the operating policy (company.setPolicy).",
  },
  {
    keys: ["command_allowlist"],
    guarded:
      "a command on it runs without asking; a person adds one by answering the approval it asks for.",
  },
  {
    keys: [
      "terminal.docker_volumes",
      "terminal.docker_extra_args",
      "terminal.docker_run_as_host_user",
    ],
    guarded:
      "the Bot's commands would reach more of this machine than the container they run in (computer.setCommandPlace) lets them.",
  },
  {
    keys: ["display.prompt_suggestions"],
    guarded:
      "Novogent's chats show no suggested next message, so each one would only cost a request to the Bot's model.",
  },
  {
    keys: ["dashboard"],
    guarded:
      "the Novogent server runs this part of Hermes for itself, and its access settings are Novogent's.",
  },
  {
    keys: ["webapp", "gateway.api_port"],
    guarded:
      "it opens another way into this machine; how people reach the installation is remoteAccess.change.",
  },
  { owner: "models.set", keys: ["model", "model_context_length"] },
  { owner: "models.setThinking", keys: ["agent.reasoning_effort"] },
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
  { owner: "abilities.setTool", keys: ["toolsets", "platform_toolsets"] },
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
    guarded:
      "it is how much of each skill's description a Bot reads before it picks one, and Novogent keeps every Bot's list wide enough to say when to use each skill.",
  },
  { owner: "company.joinBot", keys: ["skills.external_dirs"] },
  { owner: "company.setPolicy", keys: ["skills.create_dir", "checkpoints.enabled"] },
  { owner: "computer.setCommandPlace", keys: ["terminal.backend"] },
  { owner: "computer.setBrowserOnScreen", keys: ["browser.headed", "bot_desktop.auto_start"] },
  {
    owner: "messaging.savePlatform",
    keys: ["discord", "slack", "telegram", "matrix", "mattermost", "whatsapp", "platforms"],
  },
  { owner: "voice.setUp", keys: ["tts", "stt"] },
  { owner: "voice.choose", keys: ["voice.voice_chat_mode"] },
  { owner: "connections.connect", keys: ["mcp_servers"] },
  { owner: "routines.update", keys: ["cron"] },
  { owner: "bots.setBusyInput", keys: ["display.busy_input_mode"] },
  { owner: "groups.setup", keys: ["hosted_rooms"] },
  { owner: "passwords.setSource", keys: ["secrets", "vault"] },
];

// The last part of a key that holds a secret, names the variable that holds one, or lists
// environment values; Hermes keeps an UPPER_SNAKE name in the profile's .env, not in config.yaml.
const SECRET_PART =
  /^(api_key|password|password_hash|secret|client_secret|token|access_token|key_env)$|_(token|key)_env$/;
const ENVIRONMENT_PART =
  /^(env|env_passthrough|client_env_passthrough|docker_forward_env|docker_env)$/;
const ENVIRONMENT_NAME = /^[A-Z][A-Z0-9_]*$/;

const holdsSecret = (key: string): boolean => {
  return key
    .split(".")
    .some(
      (part) =>
        SECRET_PART.test(part) || ENVIRONMENT_PART.test(part) || ENVIRONMENT_NAME.test(part),
    );
};

const covers = (rule: SettingRule, key: string) =>
  rule.keys.some((keys) => hermesSettings.settingWithin(key, keys));

/** Why `set` refuses `key`, naming what changes it instead; null when `set` takes it. */
export function settingRefusal(key: string): string | null {
  const guard = SETTING_RULES.find((rule) => "guarded" in rule && covers(rule, key));
  if (guard && "guarded" in guard) return `${key} is guarded: ${guard.guarded}`;
  const owned = SETTING_RULES.find((rule) => "owner" in rule && covers(rule, key));
  if (owned && "owner" in owned)
    return `${key} belongs to ${owned.owner}; change it with that action.`;
  if (holdsSecret(key))
    return (
      `${key} holds a secret or an environment value: save it with the action that owns it ` +
      "(passwords.addKey for a key the Bot's commands read), asking the person with request_secret."
    );
  return null;
}

/** The most choices a listed setting shows; a longer list (time zones) is left to Hermes's check. */
const OPTIONS_SHOWN = 40;

function view(setting: hermesSettings.HermesSetting): HermesSettingView {
  const options =
    setting.options && setting.options.length <= OPTIONS_SHOWN ? setting.options : null;
  return {
    key: setting.key,
    type: setting.type,
    description: setting.description,
    category: setting.category,
    options,
    value: holdsSecret(setting.key)
      ? null
      : (settingValueSchema.safeParse(setting.value).data ?? null),
    refused: settingRefusal(setting.key),
  };
}

export const settingAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("list"), within: settingKeySchema.optional() }),
  z.strictObject({ op: z.literal("set"), key: settingKeySchema, value: settingValueSchema }),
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
    const reason = settingRefusal(action.key);
    if (reason) return { op: "refused", reason };
  }
  const settings = await hermesSettings.readSettings(hub.api, profile);
  if (action.op === "list") {
    const counts = new Map<string, number>();
    for (const { key } of settings) {
      const section = key.split(".")[0] ?? key;
      counts.set(section, (counts.get(section) ?? 0) + 1);
    }
    const { within } = action;
    return {
      op: "list",
      list: {
        sections: [...counts].map(([name, count]) => ({ name, count })),
        settings: within
          ? settings.filter((each) => hermesSettings.settingWithin(each.key, within)).map(view)
          : [],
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
    return { op: "refused", reason: `${key} cannot be restored by this action.` };
  try {
    const written = await hermesSettings.writeSetting(hub.api, profile, key, value);
    return settingResult.parse({
      op: "set",
      change: { key, ...written, applies: hermesSettings.appliesWhen(key) },
    });
  } catch (error) {
    if (error instanceof hermesSettings.SettingRefused)
      return { op: "refused", reason: `Hermes refused ${key}: ${error.reason}` };
    throw error;
  }
}
