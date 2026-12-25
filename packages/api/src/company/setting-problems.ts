import { createHash } from "node:crypto";

import { hermesHealth, hermesSettings, type HermesHub } from "@novogent/hermes";

import { settingValueSchema } from "../schemas/hermes-settings";
import { settingProblemSchema, type SettingProblem } from "../schemas/health";
import { isGuarded, isSecretSetting } from "./setting-actions";

// What a problem Hermes finds in a Bot's settings is about, read from Hermes's own words at 1.0.7
// (`hermes_cli/config.py`, `config_schema.py`, `config_value_checks.py`), and the one repair that is
// certain. Words this does not know stay a problem without a repair here, for a Bot to look at.

type Found = Pick<SettingProblem, "kind" | "key">;

/** The sort of problem and the setting it is in. `list` is a list kept as text, `misplaced` a setting where Hermes reads none. */
function sortOf(message: string): Found {
  if (/^(Could not load config\.yaml|Hermes storage is unavailable)/.test(message))
    return { kind: "unreadable", key: null };
  if (/^(custom_providers|Root-level keys )/.test(message)) return { kind: "servers", key: null };
  if (message.startsWith("fallback_model")) return { kind: "backup", key: null };
  if (message.startsWith("timezone ")) return { kind: "timezone", key: "timezone" };
  const quoted = /^([\w.-]+) is the quoted string [^]* Hermes expects a YAML list here/.exec(
    message,
  );
  if (quoted?.[1]) return { kind: "list", key: quoted[1] };
  const misplaced = /^Root-level key '([\w-]+)' looks misplaced/.exec(message);
  if (misplaced?.[1]) return { kind: "misplaced", key: misplaced[1] };
  const value = /^([\w.-]+) (?:should|must) be [^]*, got /.exec(message);
  if (value?.[1]) return { kind: "value", key: value[1] };
  return { kind: "other", key: null };
}

/** Names a problem by Hermes's words for it, so a repair asked for is the one the person saw. */
const idOf = (message: string) => createHash("sha256").update(message).digest("hex").slice(0, 32);

/** The change that repairs a problem for certain: the wrong value goes, or the text becomes the list it holds. */
type Repair = { key: string } & ({ op: "clear" } | { op: "set"; value: unknown[] });

interface Problem extends SettingProblem {
  repair: Repair | null;
}

export async function settingProblems(
  hub: HermesHub,
  profile: string,
  /** Masks what may hold a credential, as in every other diagnosis. */
  mask: (text: string) => string,
): Promise<Problem[]> {
  const issues = await hermesHealth.readConfigIssues(hub, profile);
  const sorted = issues.map((issue) => ({ issue, ...sortOf(issue.message) }));
  const keys = sorted.flatMap(({ key }) => key ?? []);
  const values =
    keys.length > 0
      ? await hermesSettings.readValues(hub.api, profile, keys)
      : new Map<string, hermesSettings.SettingValues>();

  return Promise.all(
    sorted.map(async ({ issue, kind, key }): Promise<Problem> => {
      const problem = {
        id: idOf(mask(issue.message)),
        severity: issue.severity,
        message: mask(issue.message),
        hint: issue.hint === null ? null : mask(issue.hint),
        kind,
        key,
      };
      const held = key === null ? undefined : values.get(key);
      const now = settingValueSchema.safeParse(held?.value).data ?? null;
      // A value nobody may see is also not one the change log may keep.
      if (key === null || now === null || isSecretSetting(key) || mask(String(now)) !== String(now))
        return { ...problem, now: null, next: null, fixable: false, repair: null };
      if (kind === "list") {
        const list = typeof now === "string" ? hermesSettings.listIn(now) : null;
        // The list would start to count, which for a guarded setting nobody decides here.
        const repair = list && !isGuarded(key) ? { key, op: "set" as const, value: list } : null;
        return { ...problem, now, next: list, fixable: repair !== null, repair };
      }
      if (kind === "misplaced") {
        const next = await hermesHealth.modelSetting(hub, profile, key);
        // Hermes reads the model's own value; another one here may be the one somebody meant.
        const repair = next === now ? { key, op: "clear" as const } : null;
        return { ...problem, now, next, fixable: repair !== null, repair };
      }
      const next = settingValueSchema.safeParse(held?.standard).data ?? null;
      return { ...problem, now, next, fixable: true, repair: { key, op: "clear" } };
    }),
  );
}

/** What the page shows of a problem; the repair itself is worked out again when it is asked for. */
export const shownProblem = (problem: Problem): SettingProblem =>
  settingProblemSchema.parse(problem);

/** Does the repair of the problem `id`. Null when Hermes no longer finds it or nothing certain repairs it. */
export async function repairProblem(
  hub: HermesHub,
  profile: string,
  id: string,
  mask: (text: string) => string,
): Promise<{ key: string; before: unknown; after: unknown; changed: boolean } | null> {
  const problem = (await settingProblems(hub, profile, mask)).find((each) => each.id === id);
  const repair = problem?.repair;
  if (!repair) return null;
  const { key } = repair;
  const written =
    repair.op === "set"
      ? await hermesSettings.writeSetting(hub.api, profile, key, repair.value)
      : await hermesSettings.clearSetting(hub, profile, key);
  return { key, ...written };
}
