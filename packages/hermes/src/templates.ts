import { execFile } from "node:child_process";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { dirname, join, posix } from "node:path";
import { promisify } from "node:util";

import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { z } from "zod";

import { readAnswerStyle, storedAnswerStyleSchema, type StoredAnswerStyle } from "./answer-style";
import type { HermesHub } from "./hub";
import { hermesProcessEnv, profileFolder } from "./install";
import { assertProfileName } from "./profile-name";
import { describeProfile, withScratch } from "./profiles";
import { routineName, taggedName } from "./routines";
import {
  companySkillsFolder,
  PLAIN_SEGMENT,
  readText,
  skillFacts,
  skillFolders,
  WALK_DEPTH,
} from "./skill-files";
import { readSkill, shareSkill, SkillFixed, SkillTaken } from "./skill-writing";
import {
  listSkills,
  readSkillUse,
  setSkillUse,
  SkillUnknown,
  type SkillProvenance,
} from "./skills";

// A Bot template is a Hermes profile distribution (`hermes profile install`) cut down to what a
// template may carry: instructions (SOUL.md, with how the Bot answers in the manifest), skills and
// routines (cron/jobs.json). Hermes's own installer copies it into a Bot, keeps memory, sessions and
// keys out and installs routines paused.

const run = promisify(execFile);

/** One file of a template, by its path inside the distribution, always written with `/`. */
export interface TemplateFile {
  path: string;
  content: string;
}

export interface TemplateSkill {
  name: string;
  description: string;
  /** The skill's folder inside the distribution, under `skills/`. */
  folder: string;
  /**
   * Every file that comes with it, by its path in the folder, SKILL.md first: a script it runs is
   * read before installing too.
   */
  files: TemplateFile[];
}

export interface TemplateRoutine {
  id: string;
  name: string;
  prompt: string;
  /** How Hermes writes the schedule, such as "every 1d" or "0 9 * * 1". */
  schedule: string | null;
}

export interface BotTemplate {
  name: string;
  version: string;
  description: string;
  instructions: string | null;
  /** How its Bot answers, which goes with the instructions. */
  answerStyle: StoredAnswerStyle;
  skills: TemplateSkill[];
  routines: TemplateRoutine[];
  /** What else the distribution ships (model settings, connections, plugins), left out of a template. */
  leftOut: string[];
}

/** What a person keeps of a template, or shares of a Bot: skills by name, routines by id. */
export interface TemplateChoice {
  instructions: boolean;
  skills: readonly string[];
  routines: readonly string[];
}

export type TemplateProblem = "not-template" | "too-big" | "unknown-part" | "unreachable" | "gone";

/** A template that cannot be read or made, with the reason a person is told. */
export class TemplateError extends Error {
  constructor(
    readonly problem: TemplateProblem,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "TemplateError";
  }
}

export const TEMPLATE_MAX_BYTES = 4 << 20;
const FILES_MAX = 400;
const CLONE_TIMEOUT_MS = 60_000;
const INSTALL_TIMEOUT_MS = 120_000;

const MANIFEST = "distribution.yaml";
const SOUL = "SOUL.md";
const CRON_STORE = "cron/jobs.json";
const CARRIED_ROOTS = new Set([MANIFEST, SOUL, "skills", "cron"]);
// Skills that come with Hermes are on every installation already.
const SHAREABLE: ReadonlySet<SkillProvenance> = new Set(["agent", "hub"]);

/** The path when it is a plain relative one a template may hold, else null. */
export function templatePath(path: string): string | null {
  if (path.length > 512 || path.includes("\\")) return null;
  const parts = path.split("/");
  return parts.every((part) => PLAIN_SEGMENT.test(part)) ? parts.join("/") : null;
}

const text = z.string().nullish();

/**
 * The routine fields a template carries, from Hermes's authored job fields: what to do and when.
 * The author's model and endpoint, scripts, delivery targets, folders and toolsets stay behind.
 */
const authoredJobSchema = z.object({
  id: z.string().regex(/^[\w-]{1,64}$/),
  name: text,
  prompt: text,
  schedule: z.union([z.string(), z.record(z.string(), z.unknown())]).nullish(),
  schedule_display: text,
  timezone: text,
  reasoning_effort: text,
  skills: z.array(z.string()).nullish(),
  skill: text,
  repeat: z.object({ times: z.number().int().positive().nullish() }).nullish(),
  grace_minutes: z.number().nonnegative().nullish(),
  catch_up: z.boolean().nullish(),
});
type AuthoredJob = z.infer<typeof authoredJobSchema>;

const cronStoreSchema = z.union([z.object({ jobs: z.array(z.unknown()) }), z.array(z.unknown())]);

/** Each job of a cron store a template may carry; a job it cannot read is left out. */
function authoredJobs(raw: unknown): AuthoredJob[] {
  const parsed = cronStoreSchema.safeParse(raw);
  if (!parsed.success) return [];
  const rows = Array.isArray(parsed.data) ? parsed.data : parsed.data.jobs;
  return rows.flatMap((row) => {
    const job = authoredJobSchema.safeParse(row);
    return job.success ? [job.data] : [];
  });
}

/** The job as the template writes it, under `name` and without the fields it never carries. */
function jobRecord(job: AuthoredJob, name: string): Record<string, unknown> {
  const record: Record<string, unknown> = { id: job.id, name };
  for (const [key, value] of Object.entries(job)) {
    if (key === "id" || key === "name" || value === null || value === undefined) continue;
    record[key] = key === "repeat" ? { times: job.repeat?.times ?? null } : value;
  }
  return record;
}

const scheduleOf = (job: AuthoredJob): string | null => {
  if (job.schedule_display?.trim()) return job.schedule_display.trim();
  if (typeof job.schedule === "string") return job.schedule.trim() || null;
  const shown = job.schedule?.display ?? job.schedule?.expr;
  return typeof shown === "string" && shown.trim() ? shown.trim() : null;
};

const manifestSchema = z.object({
  name: z.string().trim().min(1).max(200),
  version: z.union([z.string(), z.number()]).nullish(),
  description: text,
  // Novogent's own key; Hermes's installer reads past a key it does not know.
  answer_style: z.unknown().optional(),
});

function parseJson(content: string): unknown {
  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
}

/**
 * A template's parts from its files: the manifest, instructions, each skill with its files and each
 * routine. `others` names further top-level entries the source holds, reported as left out.
 */
export function readTemplate(
  files: readonly TemplateFile[],
  others: readonly string[] = [],
): BotTemplate {
  const byPath = new Map(files.map((file) => [file.path, file.content]));
  let manifest: z.infer<typeof manifestSchema>;
  try {
    manifest = manifestSchema.parse(parseYaml(byPath.get(MANIFEST) ?? ""));
  } catch (error) {
    throw new TemplateError("not-template", `No usable ${MANIFEST}`, { cause: error });
  }
  const skills: TemplateSkill[] = [];
  for (const [path, content] of byPath) {
    if (!path.startsWith("skills/") || !path.endsWith("/SKILL.md")) continue;
    const folder = posix.dirname(path);
    const facts = skillFacts(content);
    skills.push({
      name: facts.name ?? posix.basename(folder),
      description: facts.description,
      folder,
      files: [...byPath]
        .filter(([each]) => each.startsWith(`${folder}/`))
        .map(([each, text]) => ({ path: each.slice(folder.length + 1), content: text }))
        .sort((a, b) =>
          a.path === "SKILL.md" ? -1 : b.path === "SKILL.md" ? 1 : a.path.localeCompare(b.path),
        ),
    });
  }
  const store = byPath.get(CRON_STORE);
  const routines = authoredJobs(store === undefined ? null : parseJson(store)).map((job) => ({
    id: job.id,
    name: routineName({ name: job.name ?? null, prompt: job.prompt ?? null }),
    prompt: job.prompt?.trim() ?? "",
    schedule: scheduleOf(job),
  }));
  const tops = new Set([...others, ...files.map((file) => file.path.split("/")[0] ?? "")]);
  return {
    name: manifest.name,
    version: manifest.version == null ? "1.0.0" : String(manifest.version),
    description: manifest.description?.trim() ?? "",
    instructions: byPath.get(SOUL)?.trim() || null,
    answerStyle: storedAnswerStyleSchema.parse(manifest.answer_style),
    skills: skills.sort((a, b) => a.name.localeCompare(b.name)),
    routines,
    leftOut: [...tops].filter((top) => top && !CARRIED_ROOTS.has(top)).sort(),
  };
}

/** Throws when the files together pass the template size. */
function checkSize(files: readonly TemplateFile[]): void {
  const bytes = files.reduce((sum, file) => sum + Buffer.byteLength(file.content), 0);
  if (files.length > FILES_MAX || bytes > TEMPLATE_MAX_BYTES) {
    throw new TemplateError("too-big", `A template holds at most ${FILES_MAX} files and 4 MB`);
  }
}

/**
 * The text files under `root/rel` as template files named `prefix/<path>`, skipping hidden names,
 * links and binaries. `left` collects what was skipped for being too big or not text.
 */
async function readTree(
  root: string,
  rel: string,
  prefix: string,
  left: string[],
  depth = 0,
): Promise<TemplateFile[]> {
  if (depth > WALK_DEPTH) return [];
  const files: TemplateFile[] = [];
  for (const entry of await readdir(join(root, rel), { withFileTypes: true })) {
    if (!PLAIN_SEGMENT.test(entry.name)) continue;
    const childRel = rel ? `${rel}/${entry.name}` : entry.name;
    const path = `${prefix}/${childRel}`;
    if (entry.isDirectory()) {
      files.push(...(await readTree(root, childRel, prefix, left, depth + 1)));
    } else if (entry.isFile()) {
      const content = await readText(join(root, childRel));
      if (content === null) left.push(path);
      else files.push({ path, content });
    }
    if (files.length > FILES_MAX) throw new TemplateError("too-big", "Too many files");
  }
  return files;
}

const jobRowsSchema = z.array(z.unknown());

/** The Bot's routines as a template would carry them. */
async function botJobs(hub: HermesHub, profile: string): Promise<AuthoredJob[]> {
  const rows = await hub.api.request("GET", "/api/cron/jobs", {
    query: { profile },
    schema: jobRowsSchema,
  });
  const own = rows.filter(
    (row) => typeof row === "object" && row !== null && Reflect.get(row, "profile") === profile,
  );
  return authoredJobs(own);
}

/**
 * The skills a Bot can share, each with its folder: its own, those installed into it and the
 * company's it uses.
 */
async function shareableSkills(hub: HermesHub, profile: string) {
  const own = join(profileFolder(hub.install, profile), "skills");
  const company = hub.workspace ? companySkillsFolder(hub.workspace) : null;
  const [skills, ownFolders, companyFolders] = await Promise.all([
    listSkills(hub.api, profile),
    skillFolders(own),
    company ? skillFolders(company) : new Map<string, string>(),
  ]);
  return skills.flatMap(({ name, description, provenance, use }) => {
    const mine = SHAREABLE.has(provenance) ? ownFolders.get(name) : undefined;
    if (mine !== undefined) return [{ name, description, root: own, folder: mine }];
    const shared =
      provenance === "external" && use !== "off" ? companyFolders.get(name) : undefined;
    return company && shared !== undefined
      ? [{ name, description, root: company, folder: shared }]
      : [];
  });
}

/** What a Bot can share as a template: whether it has instructions, its own skills, its routines. */
export async function templateSources(hub: HermesHub, profile: string) {
  assertProfileName(profile);
  const [described, skills, jobs] = await Promise.all([
    describeProfile(hub, profile),
    shareableSkills(hub, profile),
    botJobs(hub, profile),
  ]);
  return {
    name: profile,
    description: described.description,
    instructions: described.soul.trim() !== "",
    skills: skills.map(({ name, description }) => ({ name, description })),
    routines: jobs.map((job) => ({
      id: job.id,
      name: routineName({ name: job.name ?? null, prompt: job.prompt ?? null }),
      schedule: scheduleOf(job),
    })),
  };
}

/**
 * The Bot's chosen parts as template files: a manifest, its SOUL with how it answers, each chosen
 * skill's folder (text files only) and the chosen routines without their author's model, delivery or
 * scripts.
 */
export async function snapshotTemplate(
  hub: HermesHub,
  profile: string,
  choice: TemplateChoice,
): Promise<TemplateFile[]> {
  assertProfileName(profile);
  const [described, answerStyle] = await Promise.all([
    describeProfile(hub, profile),
    choice.instructions ? readAnswerStyle(hub.api, profile) : null,
  ]);
  const files: TemplateFile[] = [
    {
      path: MANIFEST,
      content: stringifyYaml({
        name: profile,
        version: "1.0.0",
        description: described.description,
        ...(answerStyle ? { answer_style: answerStyle } : {}),
      }),
    },
  ];
  if (choice.instructions && described.soul.trim())
    files.push({ path: SOUL, content: described.soul });
  if (choice.skills.length > 0) {
    const shareable = await shareableSkills(hub, profile);
    for (const name of choice.skills) {
      const skill = shareable.find((each) => each.name === name);
      if (!skill) throw new TemplateError("unknown-part", `No skill ${name} to share`);
      const { root, folder } = skill;
      files.push(...(await readTree(join(root, folder), "", `skills/${folder}`, [])));
    }
  }
  if (choice.routines.length > 0) {
    const jobs = new Map((await botJobs(hub, profile)).map((job) => [job.id, job]));
    const chosen = choice.routines.map((id) => {
      const job = jobs.get(id);
      if (!job) throw new TemplateError("unknown-part", `No routine ${id} to share`);
      return jobRecord(job, routineName({ name: job.name ?? null, prompt: job.prompt ?? null }));
    });
    files.push({ path: CRON_STORE, content: JSON.stringify({ jobs: chosen }, null, 2) });
  }
  checkSize(files);
  return files;
}

/** The files a received template holds, kept to the paths a template may hold. */
export function templateFiles(files: readonly TemplateFile[]): TemplateFile[] {
  const kept = files.flatMap((file) => {
    const path = templatePath(file.path);
    return path ? [{ path, content: file.content }] : [];
  });
  checkSize(kept);
  return kept;
}

/** Hermes's own reading of a distribution address: a bare host path is an https one. */
export function distributionUrl(source: string): string | null {
  const trimmed = source.trim();
  const withScheme = /^[\w.-]+\.[a-z]{2,}\/[\w.-]+\/[\w.-]+/i.test(trimmed)
    ? `https://${trimmed}`
    : trimmed;
  try {
    const url = new URL(withScheme);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * A Hermes distribution's files from its git repository, cloned shallowly over https only: the
 * manifest, SOUL, skills and routines, and the names of what else it ships.
 */
export async function cloneDistribution(
  url: string,
): Promise<{ files: TemplateFile[]; others: string[] }> {
  const href = distributionUrl(url);
  if (!href) throw new TemplateError("unreachable", "Only an https git address is read");
  return withScratch(async (dir) => {
    const clone = join(dir, "clone");
    try {
      await run(
        "git",
        [
          "-c",
          "protocol.allow=never",
          "-c",
          "protocol.https.allow=always",
          "-c",
          "core.symlinks=false",
          "clone",
          // No template directory, so no hook from the machine's git setup runs on checkout.
          "--template=",
          "--depth",
          "1",
          "--single-branch",
          "--no-tags",
          "--",
          href,
          clone,
        ],
        {
          timeout: CLONE_TIMEOUT_MS,
          env: {
            PATH: process.env.PATH ?? "",
            HOME: dir,
            GIT_CONFIG_NOSYSTEM: "1",
            GIT_TERMINAL_PROMPT: "0",
          },
        },
      );
    } catch (error) {
      throw new TemplateError("unreachable", "The repository could not be cloned", {
        cause: error,
      });
    }
    const top = await readdir(clone, { withFileTypes: true });
    const left: string[] = [];
    const files: TemplateFile[] = [];
    for (const name of [MANIFEST, SOUL]) {
      const content = await readText(join(clone, name)).catch(() => null);
      if (content !== null) files.push({ path: name, content });
    }
    const store = await readText(join(clone, CRON_STORE)).catch(() => null);
    if (store !== null) files.push({ path: CRON_STORE, content: store });
    if (top.some((entry) => entry.name === "skills" && entry.isDirectory())) {
      files.push(...(await readTree(join(clone, "skills"), "", "skills", left)));
    }
    checkSize(files);
    return {
      files,
      others: top.map((entry) => entry.name).filter((name) => PLAIN_SEGMENT.test(name)),
    };
  });
}

/**
 * The chosen routines of a template as the Bot's cron store holds them: named with the Bot's tag,
 * carrying only what to do and when.
 */
export function routineRecords(
  files: readonly TemplateFile[],
  profile: string,
  ids: readonly string[],
): Record<string, unknown>[] {
  const store = files.find((file) => file.path === CRON_STORE);
  return authoredJobs(store ? parseJson(store.content) : null)
    .filter((job) => ids.includes(job.id))
    .map((job) =>
      jobRecord(
        job,
        taggedName(profile, routineName({ name: job.name ?? null, prompt: job.prompt ?? null })),
      ),
    );
}

/** Whether a skill's folder on the server's disk holds the files `files` names under `prefix`. */
async function holdsSame(
  folder: string,
  prefix: string,
  files: readonly TemplateFile[],
): Promise<boolean> {
  const read = await readTree(folder, "", prefix, []).catch((error: unknown) => {
    // More files than any template carries.
    if (error instanceof TemplateError) return [];
    throw error;
  });
  const here = new Map(read.map(({ path, content }) => [path, content]));
  const theirs = files.filter((file) => file.path.startsWith(`${prefix}/`));
  return (
    here.size === theirs.length && theirs.every(({ path, content }) => here.get(path) === content)
  );
}

/**
 * Whether the Bot now reads this skill of a template from a folder the company has already: its own
 * list holds it, or another Bot's skill is the same and becomes the company's. A skill of the same
 * name with other files is a different skill, which stays as it is.
 */
async function readsHeldSkill(
  hub: HermesHub,
  profile: string,
  skill: TemplateSkill,
  files: readonly TemplateFile[],
): Promise<boolean> {
  const read = await readSkill(hub, profile, skill.name).catch((error: unknown) => {
    if (error instanceof SkillUnknown) return null;
    throw error;
  });
  if (read && (await holdsSame(read.path, skill.folder, files))) return true;
  for (const { name: bot } of await hub.listBots()) {
    if (bot === profile) continue;
    const own = join(profileFolder(hub.install, bot), "skills");
    const folder = (await skillFolders(own)).get(skill.name);
    if (folder === undefined || !(await holdsSame(join(own, folder), skill.folder, files)))
      continue;
    try {
      await shareSkill(hub, bot, skill.name, [profile]);
      return true;
    } catch (error) {
      if (!(error instanceof SkillTaken || error instanceof SkillFixed)) throw error;
    }
  }
  return false;
}

/**
 * Brings a template's chosen skills and routines into the Bot `profile`. A skill the company already
 * has is turned on for the Bot instead of copied; the rest go in with Hermes's installer
 * (`hermes profile install <folder> --name <profile> --force`): skills merge per folder and the
 * routines arrive paused under the Bot's own name tag. Instructions go in when the Bot is made.
 */
export async function installTemplate(
  hub: HermesHub,
  profile: string,
  files: readonly TemplateFile[],
  choice: Pick<TemplateChoice, "skills" | "routines">,
): Promise<void> {
  assertProfileName(profile);
  const kept = templateFiles(files);
  const template = readTemplate(kept);
  const skills = template.skills.filter((skill) => choice.skills.includes(skill.name));
  const folders: string[] = [];
  for (const skill of skills)
    if (!(await readsHeldSkill(hub, profile, skill, kept))) folders.push(`${skill.folder}/`);
  const jobs = routineRecords(kept, profile, choice.routines);
  if (folders.length > 0 || jobs.length > 0)
    await bringParts(hub, profile, template, kept, folders, jobs);
  // A company skill for chosen Bots keeps its name off for a new Bot, whichever folder it reads.
  for (const { name } of skills)
    if ((await readSkillUse(hub.api, profile, name)) === "off")
      await setSkillUse(hub, profile, name, "needed");
}

/** Runs Hermes's installer on the template's skill `folders` and the routines `jobs`. */
async function bringParts(
  hub: HermesHub,
  profile: string,
  template: BotTemplate,
  files: readonly TemplateFile[],
  folders: readonly string[],
  jobs: readonly Record<string, unknown>[],
): Promise<void> {
  await withScratch(async (dir) => {
    const payload = join(dir, "template");
    const write = async (path: string, content: string) => {
      await mkdir(dirname(join(payload, path)), { recursive: true });
      await writeFile(join(payload, path), content);
    };
    await write(
      MANIFEST,
      stringifyYaml({
        name: profile,
        version: template.version,
        description: template.description,
      }),
    );
    for (const file of files) {
      if (folders.some((folder) => file.path.startsWith(folder)))
        await write(file.path, file.content);
    }
    if (jobs.length > 0) await write(CRON_STORE, JSON.stringify({ jobs }, null, 2));
    await run(
      hub.install.bin,
      ["profile", "install", payload, "--name", profile, "--force", "--yes"],
      { env: hermesProcessEnv(hub.install), timeout: INSTALL_TIMEOUT_MS },
    );
  });
}
