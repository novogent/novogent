import { skillFacts } from "@novogent/hermes";

import type {
  CompanySummary,
  PlanView,
  ReadyViewEntry,
  RoleSummary,
  RoleView,
} from "../schemas/plans";
import type { TemplateText } from "../schemas/templates";
import { PLAN_MAIN } from "../schemas/template-format";
import type { CompanyTemplate, Role, TemplateCatalog } from "./catalog";
import { planCost } from "./check";
import type { ReadyView, TemplateFile } from "./folder";
import { startingPlan, type Plan } from "./plan";
import type { RecordsPart } from "./records";

// Templates and plans as the API shows them: what a person decides on, with the long texts apart.

const aboutOf = (files: readonly TemplateFile[]): string =>
  skillFacts(files.find((file) => file.path === "SKILL.md")?.content ?? "").description;

const keptRecords = (records: RecordsPart | null) =>
  Object.entries(records?.datasets ?? {}).map(([name, { title, about }]) => ({
    name: title ?? name,
    about: typeof about === "string" ? about : "",
  }));

export const roleSummary = ({ manifest }: Role): RoleSummary => ({
  id: manifest.id,
  version: manifest.version,
  title: manifest.title,
  promise: manifest.promise,
  purpose: manifest.purpose,
  names: manifest.names,
  hue: manifest.hue,
  look: manifest.look,
  answers: manifest.answers,
});

const routineView = ({
  id,
  name,
  when,
  result,
  instruction,
  check,
  why,
}: Role["manifest"]["routines"][number]) => ({
  id,
  name,
  when,
  result,
  instruction,
  checked: check !== undefined,
  why,
});

export function roleView(
  catalog: TemplateCatalog,
  role: Role,
  language: Plan["language"],
): RoleView {
  const { manifest, instructions, guide, records } = role;
  return {
    ...roleSummary(role),
    instructions,
    guide,
    starters: manifest.starters,
    keeps: manifest.keeps,
    tools: manifest.tools,
    skills: manifest.skills.map((name) => ({ name, about: aboutOf(catalog.skill(name) ?? []) })),
    views: manifest.views.flatMap((id) => {
      const view = catalog.view(id, language);
      return view ? [{ name: view.manifest.title, about: view.manifest.use }] : [];
    }),
    accounts: manifest.accounts,
    routines: manifest.routines.map(routineView),
    firstTask: manifest.firstTask ?? null,
    records: keptRecords(records),
  };
}

export const readyView = ({ manifest }: ReadyView, here: boolean): ReadyViewEntry => ({
  id: manifest.id,
  version: manifest.version,
  title: manifest.title,
  promise: manifest.promise,
  use: manifest.use,
  here,
});

export const companySummary = ({ plan }: CompanyTemplate): CompanySummary => ({
  id: plan.id,
  version: plan.version,
  title: plan.title,
  promise: plan.promise,
  fits: plan.fits,
  bots: plan.bots
    .map(({ id, name, purpose, hue, look, start }) => ({ id, name, purpose, hue, look, start }))
    .sort((a, b) => Number(a.start === "later") - Number(b.start === "later")),
});

/** A template preview has no bindings. A company's plan names the Bot filling each role. */
export function planView(plan: Plan, here: ReadonlyMap<string, string> = new Map()): PlanView {
  const { policy } = plan;
  return {
    id: plan.id,
    version: plan.version,
    title: plan.title,
    promise: plan.promise,
    fits: plan.fits,
    language: plan.language,
    company: plan.company,
    questions: plan.questions,
    main: plan.main,
    bots: plan.bots.map((bot) => ({
      id: bot.id,
      role: bot.role,
      name: bot.name,
      purpose: bot.purpose,
      hue: bot.hue,
      look: bot.look,
      start: bot.start,
      when: bot.when,
      why: plan.reasons[`bots.${bot.id}`] ?? bot.why,
      reportsTo: bot.reportsTo,
      keeps: bot.keeps,
      skills: plan.skills.filter((skill) => skill.bots.includes(bot.id)).map(({ name }) => name),
      accounts: bot.accounts,
      firstTask: bot.firstTask?.title ?? null,
      botId: here.get(bot.id) ?? null,
    })),
    goals: plan.goals.map(({ id, title, target, unit, kind, why }) => ({
      id,
      title,
      target,
      unit,
      kind: kind ?? null,
      why,
    })),
    policy: {
      act: policy.act ?? null,
      record: policy.record ?? null,
      spendLimitCents: policy.spendLimitCents ?? null,
      holdSends: policy.holdSends ?? null,
      advice: policy.advice ?? null,
      reviewBot: policy.reviewBot ?? null,
      closedList: policy.closedList,
    },
    budgets: plan.budgets.map((budget) => ({ ...budget, bot: budget.bot ?? null })),
    routines: plan.routines.map((routine) => ({
      ...routineView(routine),
      bot: routine.bot,
      until: routine.until ?? null,
    })),
    skills: plan.skills.map(({ name, files, bots }) => ({ name, about: aboutOf(files), bots })),
    views: plan.views.map(({ id, view }) => ({
      id,
      name: view.manifest.title,
      about: view.manifest.use,
    })),
    groups: plan.groups,
    records: keptRecords(plan.records),
    cost: { start: planCost(startingPlan(plan)), all: planCost(plan) },
  };
}

/**
 * The long texts behind one part of a plan, or null for a part it does not have. `guide` are the
 * template's own words to the main Bot, which a draft keeps as files of its folder.
 */
export function planTexts(
  plan: Plan,
  part: string,
  guide: readonly TemplateText[] = [],
): TemplateText[] | null {
  if (part === "guide") return [...guide];
  if (part === "files") return [...plan.files];
  if (part === PLAN_MAIN)
    return plan.main.instructions
      ? [{ path: "instructions.md", content: plan.main.instructions }]
      : null;
  const [kind, id] = part.split(".");
  if (kind === "bots") {
    const bot = plan.bots.find((each) => each.id === id);
    if (!bot) return null;
    return [
      { path: "instructions.md", content: bot.instructions },
      ...(bot.firstTask ? [{ path: "first-task.md", content: bot.firstTask.body }] : []),
    ];
  }
  const skill = plan.skills.find((each) => each.name === id);
  return skill ? [...skill.files] : null;
}

/** What the plan calls a part, for a person; null for one only its kind names (`policy`). */
export function partName(plan: Plan, part: string): string | null {
  const [kind, id, of] = part.split(".");
  const bot = kind === "bots" ? plan.bots.find((each) => each.id === id) : undefined;
  if (bot) return (of === "firstTask" && bot.firstTask?.title) || bot.name;
  if (kind === "goals") return plan.goals.find((each) => each.id === id)?.title ?? null;
  if (kind === "routines") return plan.routines.find((each) => each.id === id)?.name ?? null;
  if (kind === "views")
    return plan.views.find((each) => each.id === id)?.view.manifest.title ?? null;
  return kind === "skills" ? (id ?? null) : null;
}
