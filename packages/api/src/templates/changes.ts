import type { PartMark } from "../schemas/template-format";
import type { PlanIssue } from "./check";
import type { Plan } from "./plan";

// What a company's plan changes of the template it came from, computed, so the owner reads what is
// different whatever the Bot that adapted it says. The Bot adds only the reasons.

export interface PlanChange {
  /** `bots.seo`, `goals.revenue`, `policy`. */
  part: string;
  /** `kept`: a part the template marks to adapt, left as the template's example has it. */
  kind: "added" | "removed" | "changed" | "kept";
  /** What a person calls the part: the Bot's title, the goal's, the routine's name. */
  name: string;
  /** For a changed part: which of its fields differ. */
  fields: string[];
  /** Why, in the words of the Bot that made the plan; null while it gave none. */
  reason: string | null;
}

type Part = { name: string; fields: Record<string, unknown>; mark: PartMark };

/** A plan as its parts, with the template's own notes to the Bot left out. */
function partsOf(plan: Plan): Map<string, Part> {
  const parts = new Map<string, Part>();
  const put = (
    part: string,
    name: string,
    fields: Record<string, unknown>,
    mark: PartMark = "keep",
  ) => parts.set(part, { name, fields, mark });
  put("main", "", { ...plan.main });
  for (const { mark, why: _, by: __, role: ___, when: ____, ...bot } of plan.bots)
    put(`bots.${bot.id}`, bot.purpose, bot, mark);
  for (const { mark, why: _, by: __, ...goal } of plan.goals)
    put(`goals.${goal.id}`, goal.title, goal, mark);
  for (const { mark, why: _, by: __, ...routine } of plan.routines)
    put(`routines.${routine.id}`, routine.name, routine, mark);
  for (const { name, bots, files, mark } of plan.skills)
    put(`skills.${name}`, name, { bots, files }, mark);
  for (const { id, view, mark } of plan.views)
    put(`views.${id}`, view.manifest.title, { view }, mark);
  for (const group of plan.groups) put(`groups.${group.name}`, group.name, { bots: group.bots });
  const { mark, why: _, by: __, ...policy } = plan.policy;
  put("policy", "", policy, mark);
  put("budgets", "", { budgets: plan.budgets });
  put("records", "", { records: plan.records });
  put("files", "", { files: plan.files });
  return parts;
}

/** A value with its object keys in order, so two written in another order compare equal. */
const stable = (value: unknown): string =>
  JSON.stringify(value, (_, inner: unknown) =>
    typeof inner === "object" && inner !== null && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => a.localeCompare(b)))
      : inner,
  ) ?? "";

/**
 * What `plan` adds to, leaves out of and changes in `template`, in the plan's order, and which of
 * the template's examples it keeps. Whether a part is an example is the template's mark, not the
 * plan's, so a Bot cannot settle one by changing its mark.
 */
export function planChanges(template: Plan, plan: Plan): PlanChange[] {
  const before = partsOf(template);
  const after = partsOf(plan);
  const reason = (part: string) => plan.reasons[part] ?? null;
  const changes: PlanChange[] = [];
  for (const [part, { name, fields }] of after) {
    const was = before.get(part);
    if (!was) {
      changes.push({ part, kind: "added", name, fields: [], reason: reason(part) });
      continue;
    }
    const differs = [...new Set([...Object.keys(was.fields), ...Object.keys(fields)])].filter(
      (field) => stable(was.fields[field] ?? null) !== stable(fields[field] ?? null),
    );
    if (differs.length > 0)
      changes.push({ part, kind: "changed", name, fields: differs, reason: reason(part) });
    else if (was.mark === "adapt")
      changes.push({ part, kind: "kept", name, fields: [], reason: reason(part) });
  }
  for (const [part, { name }] of before)
    if (!after.has(part))
      changes.push({ part, kind: "removed", name, fields: [], reason: reason(part) });
  return changes;
}

/**
 * What the Bot still has to say about its changes. An example it kept without a reason is an error:
 * a number nobody chose, such as a shop's refund period, would reach customers as a promise.
 */
export const changeIssues = (changes: readonly PlanChange[]): PlanIssue[] =>
  changes
    .filter((change) => !change.reason)
    .map(({ part, kind }) =>
      kind === "kept"
        ? {
            level: "error",
            part,
            message: `is still the template's example. Change it to what the owner said, or ask; when the example is right for them, say in reasons["${part}"] how you know`,
          }
        : {
            level: "warning",
            part,
            message: `is ${kind}, and reasons["${part}"] does not say why`,
          },
    );
