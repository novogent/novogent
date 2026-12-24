import type {
  HermesSettingView,
  SettingHeld,
  SettingValue,
} from "@novogent/api/schemas/hermes-settings";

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

/** The keys of the settings above, as one read asks for them. */
export const KNOWN_KEYS: string[] = SETTING_GROUPS.flatMap(({ settings }) =>
  settings.map(({ key }) => key),
);

export const knownSetting = (key: string): KnownSetting | undefined =>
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

/** The word for a speed Novogent knows (`botSettings.fast.<name>`), or null for another. */
export function fastName(value: unknown): (typeof FAST_NAMES)[(typeof FAST)[number]] | null {
  const listed = FAST.find((each) => each === value);
  return listed === undefined ? null : FAST_NAMES[listed];
}

/** A value as a form's text: a list one per line, nothing for an empty one. */
export const typedOf = (value: unknown): string =>
  Array.isArray(value) ? value.join("\n") : value === null ? "" : String(value);

/** What the typed text means for a setting of Hermes's `type`; undefined when it is not one. */
export function valueOf(
  setting: Pick<HermesSettingView, "type">,
  typed: string,
): SettingValue | undefined {
  const text = typed.trim();
  const number = text === "" ? Number.NaN : Number(text);
  switch (setting.type) {
    case "boolean":
      return typed === "true";
    case "number":
      return Number.isFinite(number) ? number : undefined;
    case "list":
      return typed
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
    case "any":
      if (text === "") return null;
      if (text === "true" || text === "false") return text === "true";
      return Number.isFinite(number) ? number : typed;
    default:
      return typed;
  }
}

/** A page that owns a setting: one of the Bot's own, whose address names it, or the workspace's. */
export type SettingPage =
  | "/company/policy"
  | "/settings/models"
  | `/bots/$botId/${"about" | "abilities" | "memory" | "computer" | "messaging" | "connections" | "routines" | "passwords"}`;

/** The page of the action that owns a setting; null where there is none. */
function pageOf(action: string): SettingPage | null {
  const [area] = action.split(".");
  if (action === "company.setPolicy") return "/company/policy";
  switch (area) {
    case "accounts":
      return "/settings/models";
    case "models":
    case "bots":
    case "voice":
      return "/bots/$botId/about";
    case "abilities":
    case "memory":
    case "computer":
    case "messaging":
    case "connections":
    case "routines":
    case "passwords":
      return `/bots/$botId/${area}`;
    default:
      return null;
  }
}

/** Where a setting that is not changed on the settings page is changed instead. */
export function heldPage(held: SettingHeld): SettingPage | null {
  if (held.by === "action") return pageOf(held.action);
  return held.by === "secret" ? pageOf("passwords.addKey") : null;
}
