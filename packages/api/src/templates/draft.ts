import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { recordsProblems, recordsText } from "./records";
import {
  companyManifestSchema,
  OWN_PLAN,
  PLAN_MAIN,
  TEMPLATE_FORMAT,
  type TemplateLanguage,
} from "../schemas/template-format";
import { NOVOGENT_VERSION } from "../version";
import type { CompanyTemplate, TemplateCatalog } from "./catalog";
import { changeIssues, planChanges, type PlanChange } from "./changes";
import { planIssues, type PlanIssue } from "./check";
import { TemplateBroken, type TemplateFile } from "./folder";
import { readPlan, type Plan } from "./plan";

// The company's plan in its working folder: a template written out in the owner's language, which the
// main Bot edits file by file. It stays there once applied, so a Bot added later and the monthly
// review read the same plan.

export const PLAN_FOLDER = "company/plan";
const PAST_PLANS = "company/plans";

/** A template nobody has here. */
export class UnknownTemplate extends Error {
  override name = "UnknownTemplate";
}

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

/** A template as a draft's files: every text written out and every role, skill and view in place. */
function draftFiles(template: CompanyTemplate, catalog: TemplateCatalog): TemplateFile[] {
  const { plan, guide, examples } = template;
  const { main, bots, skills, views, records, files, language, reasons: _, company: __ } = plan;
  const manifest = companyManifestSchema.parse({
    format: TEMPLATE_FORMAT,
    kind: "company",
    publisher: plan.publisher,
    id: plan.id,
    version: plan.version,
    needs: NOVOGENT_VERSION,
    title: plan.title,
    promise: plan.promise,
    fits: plan.fits,
    language,
    questions: plan.questions,
    main: { keeps: main.keeps },
    bots: bots.map(({ instructions: _text, role, when, firstTask, starters, ...bot }) => ({
      ...bot,
      role: role
        ? `${role}@${catalog.role(role, language)?.manifest.version ?? plan.version}`
        : null,
      ...(when ? { when } : {}),
      ...(firstTask ? { firstTask } : {}),
      ...(starters ? { starters } : {}),
    })),
    goals: plan.goals,
    policy: plan.policy,
    budgets: plan.budgets,
    routines: plan.routines,
    skills: skills.flatMap(({ files: _files, ofRole, ...skill }) => (ofRole ? [] : [skill])),
    views: views.map(({ view: _view, ...marks }) => marks),
    groups: plan.groups,
  });
  return [
    { path: "template.json", content: json(manifest) },
    ...(main.instructions
      ? [{ path: `bots/${PLAN_MAIN}.md`, content: `${main.instructions}\n` }]
      : []),
    ...bots.map((bot) => ({ path: `bots/${bot.id}.md`, content: `${bot.instructions}\n` })),
    ...skills.flatMap((skill) =>
      skill.files.map((file) => ({ ...file, path: `skills/${skill.name}/${file.path}` })),
    ),
    ...views.flatMap(({ id, view }) => [
      { path: `views/${id}/view.json`, content: json(view.manifest) },
      { path: `views/${id}/page.html`, content: view.page },
    ]),
    ...(records ? [{ path: "records.json", content: recordsText(records) }] : []),
    ...files.map((file) => ({ ...file, path: `files/${file.path}` })),
    ...(guide ? [{ path: "guide.md", content: guide }] : []),
    ...examples.map((file) => ({ ...file, path: `examples/${file.path}` })),
    ...catalog
      .roles(language)
      .map((role) => ({ path: `roles/${role.manifest.id}.md`, content: role.guide })),
  ];
}

/** A plan with nothing in it yet, for a company no template fits; its roles are still at hand. */
const blankTemplate = (language: TemplateLanguage): CompanyTemplate => ({
  guide: "",
  examples: [],
  plan: {
    publisher: "novogent",
    id: OWN_PLAN,
    version: "1.0.0",
    title: "Own plan",
    promise: "A plan written for this workspace",
    fits: "Work outside the existing templates",
    language,
    company: null,
    questions: [],
    main: { keeps: [], instructions: null },
    bots: [],
    goals: [],
    policy: { closedList: [], mark: "keep", why: "What the owner decides.", by: [] },
    budgets: [],
    routines: [],
    skills: [],
    views: [],
    groups: [],
    reasons: {},
    records: null,
    files: [],
  },
});

/**
 * Writes a template into the working folder as the company's draft plan, or an empty one for null.
 * The plan that was there moves to `company/plans`, so nothing anyone wrote is lost.
 */
export async function startDraft(
  workspace: string,
  catalog: TemplateCatalog,
  { template, language }: { template: string | null; language: TemplateLanguage },
  now = new Date(),
): Promise<Plan> {
  const from = template ? catalog.company(template, language) : blankTemplate(language);
  if (!from) throw new UnknownTemplate(template ?? "");
  const target = join(workspace, PLAN_FOLDER);
  const staged = `${target}.${randomBytes(4).toString("hex")}`;
  try {
    for (const { path, content } of draftFiles(from, catalog)) {
      await mkdir(dirname(join(staged, path)), { recursive: true });
      await writeFile(join(staged, path), content);
    }
    if (existsSync(target)) {
      const day = now.toISOString().slice(0, 10);
      await mkdir(join(workspace, PAST_PLANS), { recursive: true });
      for (let n = 1; ; n += 1) {
        const past = join(workspace, PAST_PLANS, n === 1 ? day : `${day}-${n}`);
        if (existsSync(past)) continue;
        await rename(target, past);
        break;
      }
    }
    await rename(staged, target);
  } finally {
    await rm(staged, { recursive: true, force: true });
  }
  return readPlan(target, catalog, null);
}

/** The company's plan as its files say it, with what is wrong and what differs from its template. */
export interface Draft {
  /** Null while its files cannot be read; `issues` then says why. */
  plan: Plan | null;
  issues: PlanIssue[];
  /** Empty for a plan from no template, or from a version this Novogent no longer has. */
  changes: PlanChange[];
}

/** Whether nothing keeps the draft from being applied. */
export const isReady = (draft: Draft): boolean =>
  draft.plan !== null && !draft.issues.some((issue) => issue.level === "error");

/**
 * Reads and checks the company's plan; null when it has none. `applied` says it was applied before,
 * so a newer Novogent without its template's version does not stop a Bot being added to it.
 */
export async function readDraft(
  workspace: string,
  catalog: TemplateCatalog,
  { tools, applied = false }: { tools?: ReadonlySet<string>; applied?: boolean } = {},
): Promise<Draft | null> {
  const folder = join(workspace, PLAN_FOLDER);
  if (!existsSync(join(folder, "template.json"))) return null;
  let plan: Plan;
  try {
    plan = readPlan(folder, catalog, null);
  } catch (error) {
    if (!(error instanceof TemplateBroken)) throw error;
    const issues = error.problems.map((problem): PlanIssue => {
      const [, part = "template.json", message = problem] =
        /^([^\s:]+): ([\s\S]+)$/.exec(problem) ?? [];
      return { level: "error", part, message };
    });
    return { plan: null, issues, changes: [] };
  }
  const issues = planIssues(plan, tools);
  if (plan.records) {
    const command = join(catalog.root, "commands", "records.mjs");
    for (const message of await recordsProblems(command, plan.records))
      issues.push({ level: "error", part: "records.json", message });
  }
  if (plan.id === OWN_PLAN) return { plan, issues, changes: [] };
  const template = catalog.company(plan.id, plan.language)?.plan;
  if (template?.version === plan.version) {
    const changes = planChanges(template, plan);
    return { plan, issues: [...issues, ...changeIssues(changes)], changes };
  }
  if (!applied)
    issues.push({
      level: "error",
      part: "template.json",
      message: `comes from ${plan.id} ${plan.version}, and this Novogent has ${template?.version ?? "no such template"}. Run plans.start again; this draft is kept under ${PAST_PLANS}`,
    });
  return { plan, issues, changes: [] };
}

/** Says in the draft whether a Bot is on the team now or joins later; nothing else changes. */
export async function setBotStart(
  workspace: string,
  id: string,
  start: "now" | "later",
): Promise<boolean> {
  const file = join(workspace, PLAN_FOLDER, "template.json");
  const manifest = companyManifestSchema.parse(JSON.parse(await readFile(file, "utf8")));
  const bot = manifest.bots.find((each) => each.id === id);
  if (!bot) return false;
  bot.start = start;
  const staged = `${file}.${randomBytes(4).toString("hex")}`;
  await writeFile(staged, json(manifest));
  await rename(staged, file);
  return true;
}
