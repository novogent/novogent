import { skillFacts } from "@novogent/hermes";

import { SKILL_DESCRIPTION_MAX } from "../schemas/abilities";
import { cronFields } from "../schemas/cron-line";
import { PLAN_MAIN, PLAN_OWNER } from "../schemas/template-format";
import { viewDataProblem } from "../schemas/views";
import { RECORDS_COMMAND } from "./catalog";
import type { Plan } from "./plan";

// What a plan is checked for before anyone is asked to agree to it. Each finding is a line the main
// Bot can act on, in English; `error` keeps the plan from being applied and `warning` does not.

export interface PlanIssue {
  level: "error" | "warning";
  /** The part it is about, as the template names it: `bots.sales`, `goals.revenue`. */
  part: string;
  message: string;
}

/** What a Bot does after a check: a ready plan is where Bots stop to ask a second time. */
export function afterCheck(ready: boolean, setUp: boolean): string {
  if (!ready)
    return "Correct what is wrong and check again. Ask the owner only for a fact nobody else has.";
  return setUp
    ? "The plan is ready and the company is set up already. If the owner asked for this change, that is the yes: run plans.apply now, in this turn, then tell them what comes. Do not ask whether to apply it. Only when it was your own idea, say what it adds and ask once."
    : "The plan is ready. This is the company's first setup: if the owner has not seen this plan, show it now with its Bots and weekly routine runs, and ask once. If they saw it and said yes, run plans.apply now, in this turn, and do not ask again; a change they asked for with the yes is part of it.";
}

/** The routine runs of a week, and how many of them always wake a Bot. */
export interface PlanCost {
  bots: number;
  runs: number;
  /** Runs with no check before them, each a use of the model whether or not there is work. */
  waking: number;
}

const WEEK_MINUTES = 7 * 24 * 60;

/** The runs of a week one routine makes, to the nearest whole; none for one that runs once. */
export function runsPerWeek(when: Plan["routines"][number]["when"]): number {
  switch (when.kind) {
    case "time":
      return when.days.length;
    case "times":
      return when.hours.length * when.days.length;
    case "every":
      return Math.round(WEEK_MINUTES / when.minutes);
    case "once":
    case "month":
    case "year":
      return 0;
    case "cron": {
      const fields = cronFields(when.line);
      if (!fields) return 0;
      const { hours, minutes, monthDays, months, weekdays } = fields;
      const inMonth = monthDays === null ? 0 : monthDays === "last" ? 1 : monthDays.length;
      const days = weekdays || inMonth ? (weekdays?.length ?? 0) + (inMonth * 7 * 12) / 365 : 7;
      const share = (months?.length ?? 12) / 12;
      return Math.round(minutes.length * hours.length * Math.min(7, days) * share);
    }
  }
}

/** What the plan's routines cost a week; give it the starting plan for the team it begins with. */
export function planCost(plan: Plan): PlanCost {
  const runs = (list: Plan["routines"]) =>
    list.reduce((sum, routine) => sum + runsPerWeek(routine.when), 0);
  return {
    bots: plan.bots.length,
    runs: runs(plan.routines),
    waking: runs(plan.routines.filter((routine) => !routine.check)),
  };
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Every text a Bot works from, with the part it belongs to and the Bots that read it. */
function* told(plan: Plan): Generator<{ part: string; text: string; readers: string[] }> {
  if (plan.main.instructions)
    yield { part: "main", text: plan.main.instructions, readers: [PLAN_MAIN] };
  for (const bot of plan.bots) {
    yield { part: `bots.${bot.id}`, text: bot.instructions, readers: [bot.id] };
    if (bot.firstTask)
      yield { part: `bots.${bot.id}.firstTask`, text: bot.firstTask.body, readers: [bot.id] };
  }
  for (const routine of plan.routines) {
    const { check } = routine;
    yield {
      part: `routines.${routine.id}`,
      text: check
        ? `${routine.instruction}\n${check.file} ${(check.args ?? []).join(" ")}`
        : routine.instruction,
      readers: [routine.bot],
    };
  }
  for (const skill of plan.skills)
    for (const file of skill.files)
      yield { part: `skills.${skill.name}`, text: file.content, readers: skill.bots };
}

// What a person must agree to is the operating policy's, which a company tightens or loosens once; a
// sentence that names the policy leaves it there and passes.
const FIXED_GATE =
  /\b(?:(?:is|are) a person's decision|a person decides|(?<!what )waits? for (?:a|the) (?:person|owner)\b|(?:needs?|without) (?:a|the) (?:person's|owner's) (?:yes|approval|sign-off))/i;
const LEAVES_IT_TO_POLICY = /\b(?:policy|closed list|spending limit|holds? sends)\b/i;

/** The sentence of a text that decides, for every company, what a person must agree to. */
function fixedGate(text: string): string | undefined {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .find((sentence) => FIXED_GATE.test(sentence) && !LEAVES_IT_TO_POLICY.test(sentence))
    ?.trim();
}

const COMMAND_WORD = /^[a-z][a-z0-9-]*$/;

/** What a text runs that the plan does not bring: another command, or a report or dataset it lacks. */
function* badCommands(plan: Plan, text: string): Generator<string> {
  const files = new Set(plan.files.map((file) => file.path));
  for (const [command] of text.matchAll(/\bcompany\/bin\/[\w.-]*\w/g))
    if (!files.has(command) && !(command === RECORDS_COMMAND && plan.records))
      yield `names the command ${command}, which the plan does not bring`;
  if (!plan.records) return;
  const { datasets, reports, billing } = plan.records;
  // A command stands between backticks in a text, or alone on a routine's check line.
  for (const [, words = ""] of text.matchAll(/\brecords\.mjs ([^`\n]*)/g)) {
    const [action = "", ...rest] = words.split(/\s+/);
    const end = rest.findIndex((word) => !COMMAND_WORD.test(word));
    const named = end < 0 ? rest : rest.slice(0, end);
    if (action === "report") {
      for (const name of named)
        if (!(name in reports)) yield `runs the report ${name}, which records.json does not have`;
    } else if (["add", "set", "list"].includes(action)) {
      const [name] = named;
      if (name && !(name in datasets))
        yield `uses the dataset ${name}, which records.json does not have`;
    } else if (action === "invoice") {
      if (!billing) yield "drafts an invoice, but records.json has no billing";
    } else if (COMMAND_WORD.test(action) && !["goals", "month", "help"].includes(action))
      yield `runs records.mjs ${action}, which is not one of its commands`;
  }
}

function* repeated(list: readonly { key: string; of: string }[]): Generator<[string, string[]]> {
  const owners = new Map<string, string[]>();
  for (const { key, of } of list) owners.set(key, [...(owners.get(key) ?? []), of]);
  for (const [key, of] of owners) if (of.length > 1) yield [key, of];
}

/**
 * Everything wrong with how the plan's parts fit together; empty for a plan ready to apply. `tools`
 * are the toolsets this Hermes has, when the caller asked it.
 */
export function planIssues(plan: Plan, tools?: ReadonlySet<string>): PlanIssue[] {
  const issues: PlanIssue[] = [];
  const error = (part: string, message: string) => issues.push({ level: "error", part, message });
  const warn = (part: string, message: string) => issues.push({ level: "warning", part, message });

  const bots = new Map(plan.bots.map((bot) => [bot.id, bot]));
  const known = (id: string) => id === PLAN_MAIN || bots.has(id);
  const here = (id: string) => id === PLAN_MAIN || bots.get(id)?.start === "now";
  const routines = new Map(plan.routines.map((routine) => [routine.id, routine]));
  const questions = new Set(plan.questions.map((question) => question.id));

  if (!plan.company) error("company", "needs one line describing what this workspace is for");
  for (const [kind, ids] of [
    ["bots", plan.bots.map((bot) => bot.id)],
    ["goals", plan.goals.map((goal) => goal.id)],
    ["routines", plan.routines.map((routine) => routine.id)],
    ["questions", plan.questions.map((question) => question.id)],
    ["bot names", plan.bots.map((bot) => plain(bot.name))],
    ["routine names", plan.routines.map((routine) => `${routine.bot}: ${plain(routine.name)}`)],
  ] as const)
    for (const [id] of repeated(ids.map((id) => ({ key: id, of: id }))))
      error(kind, `${id} is there twice`);

  for (const bot of plan.bots) {
    const part = `bots.${bot.id}`;
    if (bot.reportsTo !== PLAN_OWNER && !known(bot.reportsTo))
      error(part, `reports to ${bot.reportsTo}, which is not in the plan`);
    else if (bot.start === "now" && bot.reportsTo !== PLAN_OWNER && !here(bot.reportsTo))
      error(part, `reports to ${bot.reportsTo}, which is only added later`);
    const seen = new Set<string>();
    for (let at: string | undefined = bot.id; at && bots.has(at); at = bots.get(at)?.reportsTo) {
      if (seen.has(at)) {
        error(part, "its reporting line runs in a circle");
        break;
      }
      seen.add(at);
    }
    if (bot.start === "later" && !bot.when)
      error(part, "is added later but `when` does not say what shows it is time");
    if (bot.keeps.length === 0) error(part, "keeps nothing, so no one would bring it work");
    for (const tool of [...bot.tools.on, ...bot.tools.off])
      if (tools && !tools.has(tool))
        error(part, `sets the tool ${tool}, which Hermes does not have`);
    if (bot.start === "now" && !bot.firstTask)
      warn(part, "has no first task to prove it can do its job");
  }

  for (const [name, { title }] of Object.entries(plan.records?.datasets ?? {}))
    if (!title) warn("records", `the dataset ${name} has no title, the name the owner reads`);

  const keeps = [
    ...plan.main.keeps.map((text) => ({ key: plain(text), of: PLAN_MAIN })),
    ...plan.bots.flatMap((bot) => bot.keeps.map((text) => ({ key: plain(text), of: bot.id }))),
  ];
  for (const [text, of] of repeated(keeps))
    error("bots", `${of.join(" and ")} both keep "${text}"; one thing has one keeper`);

  for (const goal of plan.goals) {
    const part = `goals.${goal.id}`;
    const routine = routines.get(goal.reportedBy);
    if (!routine) error(part, `is reported by the routine ${goal.reportedBy}, which is not there`);
    else if (!here(routine.bot))
      error(part, `is reported by ${routine.bot}, which is only added later`);
    const measured = /^reports\/goals\/([\w-]+)\.md$/.exec(goal.sourceFile)?.[1];
    if (measured && !(measured in (plan.records?.goals ?? {})))
      error(part, `reads ${goal.sourceFile}, which records.json has no goal ${measured} to write`);
  }

  for (const { id, bot, until } of plan.routines) {
    if (!known(bot)) error(`routines.${id}`, `belongs to ${bot}, which is not in the plan`);
    if (until && !known(until))
      error(`routines.${id}`, `is ${until}'s until then, which is not in the plan`);
  }
  for (const budget of plan.budgets) {
    if (budget.of === "company" ? budget.bot : !budget.bot)
      error("budgets", `a ${budget.of} budget ${budget.bot ? "names no Bot" : "names its Bot"}`);
    else if (budget.bot && !known(budget.bot))
      error("budgets", `one is for ${budget.bot}, which is not in the plan`);
  }
  for (const group of plan.groups)
    for (const id of group.bots)
      if (!known(id)) error("groups", `${group.name} has ${id}, which is not in the plan`);
  const { reviewBot } = plan.policy;
  if (reviewBot && !here(reviewBot))
    error("policy", `${reviewBot} reviews risky work but is not on the starting team`);

  for (const skill of plan.skills) {
    const part = `skills.${skill.name}`;
    for (const id of skill.bots)
      if (!known(id)) error(part, `is for ${id}, which is not in the plan`);
    const text = skill.files.find((file) => file.path === "SKILL.md")?.content;
    if (text === undefined) {
      error(part, "has no SKILL.md");
      continue;
    }
    const { name, description } = skillFacts(text);
    if (name !== skill.name) error(part, `its SKILL.md calls it ${name ?? "nothing"}`);
    if (!description || description.length > SKILL_DESCRIPTION_MAX)
      error(part, `its description is missing or longer than ${SKILL_DESCRIPTION_MAX} characters`);
  }
  for (const { id, view } of plan.views) {
    const problem = viewDataProblem(view.manifest.schema, view.manifest.sample);
    if (problem) error(`views.${id}`, `its sample does not meet its schema: ${problem}`);
  }

  for (const [part, by] of [
    ...plan.bots.map((each) => [`bots.${each.id}`, each.by] as const),
    ...plan.goals.map((each) => [`goals.${each.id}`, each.by] as const),
    ...plan.routines.map((each) => [`routines.${each.id}`, each.by] as const),
    ...plan.skills.map((each) => [`skills.${each.name}`, each.by] as const),
    ...plan.views.map((each) => [`views.${each.id}`, each.by] as const),
    ["policy", plan.policy.by] as const,
  ])
    for (const id of by)
      if (!questions.has(id)) error(part, `depends on the question ${id}, which is not asked`);

  const skills = new Map(plan.skills.map((skill) => [skill.name, new Set(skill.bots)]));
  for (const { part, text, readers } of told(plan)) {
    for (const problem of badCommands(plan, text)) error(part, problem);
    const gate = fixedGate(text);
    if (gate)
      warn(
        part,
        `decides for every company what a person must agree to ("${gate}"); leave it to the operating policy's closed list and spending limit`,
      );
    for (const [, name = ""] of text.matchAll(/`([a-z][a-z0-9-]*)` skill\b/g)) {
      const users = skills.get(name);
      if (!users) error(part, `names the skill ${name}, which is not in the plan`);
      else
        for (const id of readers)
          if (!users.has(id)) error(part, `names the skill ${name}, which ${id} does not have`);
    }
    for (const [, id = ""] of text.matchAll(/(?:^|[\s(`])@([a-z0-9][a-z0-9_-]*)/gm)) {
      if (!known(id)) error(part, `names @${id}, who is not in the plan`);
      else if (!here(id) && readers.some(here))
        warn(part, `names @${id}, who is only added later; say who does it until then`);
    }
  }
  return issues;
}
