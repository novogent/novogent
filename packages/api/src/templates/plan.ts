import { existsSync } from "node:fs";
import { join } from "node:path";

import {
  companyManifestSchema,
  templateInstructionsSchema,
  type CompanyManifest,
  type RoleManifest,
  type TemplateLanguage,
} from "../schemas/template-format";
import type { Starter } from "../schemas/starters";
import type { Role, TemplateCatalog } from "./catalog";
import {
  filesUnder,
  manifestOf,
  parsed,
  readView,
  skillFiles,
  TemplateBroken,
  textAt,
  textsOf,
  type ReadyView,
  type TemplateFile,
} from "./folder";
import { companyRecordsSchema, joinedRecords, type RecordsPart } from "./records";

// A company's plan: a template's folder, or the draft a Bot adapted from one, with every role, skill
// and view it names in place. The check, the changes and the engine read only this.

type Marks = Pick<CompanyManifest["bots"][number], "mark" | "why" | "by">;

export interface PlanBot extends Marks {
  id: string;
  /** The role it starts from, without its version; null for a Bot made for this company alone. */
  role: string | null;
  start: "now" | "later";
  when: string | null;
  name: string;
  purpose: string;
  hue: number;
  look: RoleManifest["look"];
  answers: RoleManifest["answers"];
  /** Its own; null for its role's, which each person reads in their language. */
  starters: Starter[] | null;
  reportsTo: string;
  keeps: string[];
  tools: RoleManifest["tools"];
  skills: string[];
  accounts: RoleManifest["accounts"];
  firstTask: RoleManifest["firstTask"] | null;
  instructions: string;
}

export interface PlanSkill extends Marks {
  name: string;
  bots: string[];
  files: readonly TemplateFile[];
  /** It comes with a role, so the template says nothing of its own about it. */
  ofRole: boolean;
}

export interface PlanView extends Marks {
  id: string;
  view: ReadyView;
}

export interface Plan extends Pick<
  CompanyManifest,
  | "publisher"
  | "id"
  | "version"
  | "title"
  | "promise"
  | "fits"
  | "questions"
  | "goals"
  | "policy"
  | "budgets"
  | "routines"
  | "groups"
  | "reasons"
> {
  language: TemplateLanguage;
  /** The company in one line; null in a template, which fits many. */
  company: string | null;
  main: CompanyManifest["main"] & { instructions: string | null };
  bots: PlanBot[];
  skills: PlanSkill[];
  views: PlanView[];
  /** The records command's settings; null for a company that keeps no records with it. */
  records: RecordsPart | null;
  /** Files copied into the working folder, by their path there. */
  files: readonly TemplateFile[];
}

/** The plan's file that holds the records command's settings in the working folder. */
export const RECORDS_FILE = "company/records.json";

/** A Bot's fields with its role's where the template left one out. */
function planBot(
  folder: string,
  bot: CompanyManifest["bots"][number],
  role: Role | null,
  problems: string[],
): PlanBot | null {
  const from = role?.manifest;
  const need = <T>(field: string, value: T | undefined): T | undefined => {
    if (value === undefined)
      problems.push(`bots.${bot.id}: ${field} is missing, and no role gives it`);
    return value;
  };
  const own = textAt(folder, `bots/${bot.id}.md`);
  const name = need("name", bot.name ?? from?.names[0]);
  const purpose = need("purpose", bot.purpose ?? from?.purpose);
  const hue = need("hue", bot.hue ?? from?.hue);
  const look = need("look", bot.look ?? from?.look);
  const instructions = need(
    `its instructions, bots/${bot.id}.md,`,
    own === null
      ? role?.instructions
      : parsed(templateInstructionsSchema, own, `bots/${bot.id}.md`),
  );
  if (
    name === undefined ||
    purpose === undefined ||
    hue === undefined ||
    look === undefined ||
    instructions === undefined
  )
    return null;
  return {
    id: bot.id,
    role: bot.role?.split("@")[0] ?? null,
    start: bot.start,
    when: bot.when ?? null,
    mark: bot.mark,
    why: bot.why,
    by: bot.by,
    name,
    purpose,
    hue,
    look,
    answers: bot.answers ?? from?.answers ?? {},
    starters: bot.starters ?? null,
    reportsTo: bot.reportsTo,
    keeps: bot.keeps ?? from?.keeps ?? [],
    tools: bot.tools ?? from?.tools ?? { on: [], off: [] },
    skills: bot.skills ?? from?.skills ?? [],
    accounts: bot.accounts ?? from?.accounts ?? [],
    firstTask: bot.firstTask ?? from?.firstTask ?? null,
    instructions,
  };
}

/** Every skill of the plan once, with the Bots that use it; the folder's own files win. */
function planSkills(
  folder: string,
  manifest: CompanyManifest,
  bots: readonly PlanBot[],
  catalog: TemplateCatalog,
  problems: string[],
): PlanSkill[] {
  const own = skillFiles(filesUnder(join(folder, "skills")));
  const skills = new Map<string, PlanSkill>();
  const put = (name: string, users: readonly string[], marks: Marks | null) => {
    const known = skills.get(name);
    if (known) {
      known.bots = [...new Set([...known.bots, ...users])];
      return;
    }
    const files = own.get(name) ?? catalog.skill(name);
    if (!files) {
      problems.push(`skills.${name}: there is no skills/${name}/SKILL.md, and no role brings it`);
      return;
    }
    skills.set(name, {
      name,
      bots: [...users],
      files,
      ofRole: marks === null,
      ...(marks ?? { mark: "keep", why: "It comes with the role.", by: [] }),
    });
  };
  for (const { name, bots: users, mark, why, by } of manifest.skills)
    put(name, users, { mark, why, by });
  for (const bot of bots) for (const name of bot.skills) put(name, [bot.id], null);
  for (const name of own.keys())
    if (!skills.has(name)) problems.push(`skills.${name}: no Bot of the plan uses it`);
  return [...skills.values()];
}

/**
 * Reads a plan from `folder`. `language` reads a template in that language; null reads a draft,
 * which names its own. Everything wrong is one {@link TemplateBroken}.
 */
export function readPlan(
  folder: string,
  catalog: TemplateCatalog,
  language: TemplateLanguage | null,
): Plan {
  const texts = language ? textsOf(folder, language) : new Map<string, string>();
  const manifest = manifestOf(folder, "template.json", companyManifestSchema, texts);
  const spoken = language ?? manifest.language;
  if (!spoken) throw new TemplateBroken(["template.json: language is missing"]);
  const problems: string[] = [];

  const bots = manifest.bots.flatMap((bot) => {
    const id = bot.role?.split("@")[0];
    const role = id ? catalog.role(id, spoken) : null;
    if (language && role && bot.role !== `${id}@${role.manifest.version}`)
      problems.push(`bots.${bot.id}: ${bot.role} is not the role this Novogent has`);
    return planBot(folder, bot, role, problems) ?? [];
  });
  const skills = planSkills(folder, manifest, bots, catalog, problems);
  const views = manifest.views.flatMap(({ id, ...marks }) => {
    const own = join(folder, "views", id);
    const view = existsSync(own) ? readView(own, new Map()) : catalog.view(id, spoken);
    if (!view) problems.push(`views.${id}: there is no ready view of this name`);
    return view ? [{ id, view, ...marks }] : [];
  });

  let records: RecordsPart | null = null;
  if (existsSync(join(folder, "records.json"))) {
    const { from, ...own } = manifestOf(folder, "records.json", companyRecordsSchema, texts);
    const brought = from.flatMap((id) => {
      const part = catalog.role(id, spoken)?.records;
      if (!part) problems.push(`records.json: the role ${id} brings no records`);
      return part ?? [];
    });
    records = joinedRecords([...brought, own]);
  }
  if (problems.length > 0) throw new TemplateBroken(problems);

  const { publisher, id, version, title, promise, fits, questions, goals } = manifest;
  return {
    publisher,
    id,
    version,
    title,
    promise,
    fits,
    questions,
    goals,
    policy: manifest.policy,
    budgets: manifest.budgets,
    routines: manifest.routines,
    groups: manifest.groups,
    reasons: manifest.reasons,
    language: spoken,
    company: manifest.company ?? null,
    main: { ...manifest.main, instructions: textAt(folder, "bots/main.md")?.trim() || null },
    bots,
    skills,
    views,
    records,
    files: filesUnder(join(folder, "files")),
  };
}

/**
 * The plan as it stands now: its starting Bots, with what belongs to a Bot that comes later left out
 * or, for a routine that names one, done by another Bot until then.
 */
export function startingPlan(plan: Plan): Plan {
  const here = new Set([
    "main",
    ...plan.bots.filter((bot) => bot.start === "now").map((b) => b.id),
  ]);
  return {
    ...plan,
    bots: plan.bots.filter((bot) => bot.start === "now"),
    routines: plan.routines.flatMap((routine) => {
      const bot = here.has(routine.bot) ? routine.bot : routine.until;
      return bot && here.has(bot) ? [{ ...routine, bot }] : [];
    }),
    skills: plan.skills
      .map((skill) => ({ ...skill, bots: skill.bots.filter((id) => here.has(id)) }))
      .filter((skill) => skill.bots.length > 0),
    budgets: plan.budgets.filter((budget) => !budget.bot || here.has(budget.bot)),
    groups: plan.groups
      .map((group) => ({ ...group, bots: group.bots.filter((id) => here.has(id)) }))
      .filter((group) => group.bots.length > 1),
  };
}

/** One Bot made from a role, as a plan of its own, so a single Bot and a company install alike. */
export function planOfRole(
  catalog: TemplateCatalog,
  role: Role,
  bot: Pick<PlanBot, "id" | "name"> & Partial<PlanBot>,
  language: TemplateLanguage,
): Plan {
  const { manifest, instructions, skills, records } = role;
  const { publisher, id, version, title, promise } = manifest;
  const marks: Marks = { mark: "keep", why: "It comes with the role.", by: [] };
  return {
    publisher,
    id,
    version,
    title,
    promise,
    language,
    company: null,
    fits: promise,
    questions: [],
    main: { keeps: [], instructions: null },
    bots: [
      {
        role: id,
        start: "now",
        when: null,
        ...marks,
        purpose: manifest.purpose,
        hue: manifest.hue,
        look: manifest.look,
        answers: manifest.answers,
        starters: null,
        reportsTo: "main",
        keeps: manifest.keeps,
        tools: manifest.tools,
        skills: manifest.skills,
        accounts: manifest.accounts,
        firstTask: manifest.firstTask ?? null,
        instructions,
        ...bot,
      },
    ],
    goals: [],
    policy: { closedList: [], ...marks },
    budgets: [],
    routines: manifest.routines.map((routine) => ({ ...routine, bot: bot.id, ...marks })),
    groups: [],
    reasons: {},
    skills: [...skills].map(([name, files]) => ({
      name,
      bots: [bot.id],
      files,
      ofRole: true,
      ...marks,
    })),
    views: manifest.views.flatMap((name) => {
      const view = catalog.view(name, language);
      return view ? [{ id: name, view, ...marks }] : [];
    }),
    records,
    files: [],
  };
}
