import { settingValueSchema } from "@novogent/api/schemas/hermes-settings";
import { channelRuleOf } from "@novogent/api/schemas/messaging";
import { platformName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useMemo } from "react";
import type { z } from "zod";

export type SettingValue = z.infer<typeof settingValueSchema>;

type Shown =
  | { as: "switch" }
  /** A number picked from a list; `none` is the value that means no limit. */
  | { as: "steps" | "helpers" | "seconds"; values: readonly number[]; none?: number | null }
  | { as: "share"; values: readonly number[] }
  | { as: "fast" };

type Named =
  | "maxTurns"
  | "runBudget"
  | "summarize"
  | "summarizeAt"
  | "helpersAtOnce"
  | "helperSteps"
  | "questionWait"
  | "helperIdle"
  | "fast"
  | "streaming"
  | "interim"
  | "footer";

export type KnownSetting = { key: string; name: Named } & Shown;

const STEPS = [10, 25, 50, 100, 250, 500] as const;
const FAST = ["", "fast", "auto", "cold"] as const;
const FAST_NAMES = { "": "off", fast: "fast", auto: "auto", cold: "cold" } as const;

/**
 * The Hermes settings a person would change, in the groups of a Bot's settings page. Each is read
 * from the Bot's own config at the installed Hermes; the messaging service's own time limits are
 * the main profile's for every Bot, so they stay under the advanced part.
 */
export const SETTING_GROUPS = [
  {
    id: "work",
    settings: [
      { key: "agent.max_turns", name: "maxTurns", as: "steps", values: STEPS, none: null },
      {
        key: "agent.run_budget_seconds",
        name: "runBudget",
        as: "seconds",
        values: [300, 900, 1800, 3600, 7200, 14_400],
        none: null,
      },
    ],
  },
  {
    id: "summary",
    settings: [
      { key: "compression.enabled", name: "summarize", as: "switch" },
      {
        key: "compression.threshold",
        name: "summarizeAt",
        as: "share",
        values: [0.3, 0.4, 0.5, 0.6, 0.75, 0.85, 0.9],
      },
    ],
  },
  {
    id: "helpers",
    settings: [
      {
        key: "delegation.max_concurrent_children",
        name: "helpersAtOnce",
        as: "helpers",
        values: [1, 2, 3, 5, 10, 20],
      },
      {
        key: "delegation.max_iterations",
        name: "helperSteps",
        as: "steps",
        values: STEPS,
        none: null,
      },
    ],
  },
  {
    id: "time",
    settings: [
      {
        key: "agent.clarify_timeout",
        name: "questionWait",
        as: "seconds",
        values: [30, 90, 300, 900, 3600],
        none: 0,
      },
      {
        key: "delegation.child_timeout_seconds",
        name: "helperIdle",
        as: "seconds",
        values: [60, 300, 900, 1800, 3600],
        none: 0,
      },
    ],
  },
  { id: "speed", settings: [{ key: "agent.service_tier", name: "fast", as: "fast" }] },
  {
    id: "channels",
    settings: [
      { key: "streaming.enabled", name: "streaming", as: "switch" },
      { key: "display.interim_assistant_messages", name: "interim", as: "switch" },
      { key: "display.runtime_footer.enabled", name: "footer", as: "switch" },
    ],
  },
] as const satisfies readonly { id: string; settings: readonly KnownSetting[] }[];

export const KNOWN_KEYS: string[] = SETTING_GROUPS.flatMap(({ settings }) =>
  settings.map(({ key }) => key),
);

const known = (key: string): KnownSetting | undefined =>
  SETTING_GROUPS.flatMap(({ settings }): readonly KnownSetting[] => settings).find(
    (setting) => setting.key === key,
  );

/** The value a control stands on: every spelling Hermes takes for no limit or for off is one. */
export function plainValue(setting: KnownSetting, value: unknown): unknown {
  if (setting.as === "fast") return value === "normal" || value === null ? "" : value;
  if (!("none" in setting) || setting.none === undefined) return value;
  const none =
    value === null ||
    (typeof value === "number" && value <= 0) ||
    (typeof value === "string" && /^(none|unlimited|inf)?$/i.test(value.trim()));
  return none ? setting.none : value;
}

/** The values a control lists, with the one in use when somebody set another. */
export function choicesOf(setting: KnownSetting, value: unknown): unknown[] {
  if (setting.as === "switch") return [];
  const listed: unknown[] =
    setting.as === "fast"
      ? [...FAST]
      : [
          ...("none" in setting && setting.none !== undefined ? [setting.none] : []),
          ...setting.values,
        ];
  const now = plainValue(setting, value);
  return listed.includes(now) ? listed : [...listed, now];
}

/** The words of a Bot's settings: their names, and their values as a person reads them. */
export function useSettingWords() {
  const { t, i18n } = useTranslation();
  return useMemo(() => {
    const percent = new Intl.NumberFormat(i18n.language, {
      style: "percent",
      maximumFractionDigits: 0,
    });
    const duration = (seconds: number) => {
      const [unit, size] =
        seconds % 3600 === 0
          ? (["hour", 3600] as const)
          : seconds % 60 === 0
            ? (["minute", 60] as const)
            : (["second", 1] as const);
      return new Intl.NumberFormat(i18n.language, {
        style: "unit",
        unit,
        unitDisplay: "long",
      }).format(seconds / size);
    };
    const words = (setting: KnownSetting, raw: unknown): string => {
      const value = plainValue(setting, raw);
      if (setting.as === "switch")
        return t(value === true ? "botSettings.advanced.on" : "botSettings.advanced.off");
      if (setting.as === "fast") {
        const listed = FAST.find((each) => each === value);
        return listed === undefined ? String(value) : t(`botSettings.fast.${FAST_NAMES[listed]}`);
      }
      if ("none" in setting && setting.none === value) return t("botSettings.noLimit");
      if (typeof value !== "number") return String(value);
      if (setting.as === "share") return t("botSettings.full", { percent: percent.format(value) });
      if (setting.as === "seconds") return duration(value);
      return setting.as === "steps"
        ? t("botSettings.steps", { count: value })
        : t("botSettings.helpers", { count: value });
    };
    return {
      words,
      /** A setting of the change log by its key: its name and values here, or null for another. */
      logged: (key: string): { name: string; value: (raw: unknown) => string | null } | null => {
        const setting = known(key);
        if (setting)
          return {
            name: t(`botSettings.known.${setting.name}`),
            value: (raw) => words(setting, raw),
          };
        const channel = channelRuleOf(key);
        if (!channel) return null;
        return {
          name: `${platformName(channel.platform)}: ${t(`messaging.rules.${channel.rule}`)}`,
          value: (raw) => {
            if (channel.rule === "mention" && typeof raw === "boolean")
              return t(raw ? "messaging.rules.mentioned" : "messaging.rules.always");
            if (channel.rule === "together" && typeof raw === "boolean")
              return t(raw ? "messaging.rules.shared" : "messaging.rules.own");
            if (raw === "pair" || raw === "decline" || raw === "ignore")
              return t(`messaging.rules.stranger.${raw}`);
            return null;
          },
        };
      },
    };
  }, [t, i18n.language]);
}
