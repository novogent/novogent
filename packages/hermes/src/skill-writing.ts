import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { access, cp, mkdir, realpath, rename, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";

import { parseDocument, stringify as stringifyYaml } from "yaml";
import { z } from "zod";

import { HermesApiError } from "./api";
import { forEveryBot, refreshEveryPrompt, widenSkillIndex } from "./company";
import { restore, trash } from "./folder";
import type { HermesHub } from "./hub";
import { hermesProcessEnv, profileFolder } from "./install";
import { PLUGIN } from "./plugin-links";
import { assertProfileName } from "./profile-name";
import { refreshPromptsAfterSave } from "./profiles";
import {
  CHOSEN_BOTS,
  companySkillsFolder,
  isForChosenBots,
  PLAIN_SEGMENT,
  readText,
  SKILL_FILE_FOLDERS,
  skillFileEntries,
  skillFolders,
  type SkillFileEntry,
} from "./skill-files";
import {
  findSkill,
  SkillUnknown,
  inTurn,
  listSkills,
  readSkillFile,
  readSkillUse,
  skillChanges,
  undoSkillChange,
  writeSkillUse,
  type HermesSkill,
  type SkillUse,
} from "./skills";

// A person writes a skill, changes it, takes it away or turns it on for another Bot. A skill is one
// folder and is never copied: it is a Bot's own, or it is in the company's skills folder, which every
// Bot reads, each with the skill on or off. Turning a Bot's own skill on for another Bot moves its
// folder there. Hermes's HTTP routes write SKILL.md in either place; a change that also writes the
// files beside it goes through Novogent's plugin, which runs Hermes's own skill writer, because those
// routes take no files. Its curator archives a Bot's own skill and the working folder's trash keeps a
// company one, so a removal can be undone.

/** A skill that cannot be changed this way: built in, installed, or from a folder a person set. */
export class SkillFixed extends Error {
  override name = "SkillFixed";
}

/** A skill of this name is there already. */
export class SkillTaken extends Error {
  override name = "SkillTaken";
}

/** The skill is no longer as the person read it, or as the change to undo left it. */
export class SkillChanged extends Error {
  override name = "SkillChanged";
}

/** Hermes refused the skill; the message is its reason. */
export class SkillRefused extends Error {
  override name = "SkillRefused";
}

/**
 * Where a skill lives: `own` in the Bot's profile, `installed` there from the hub, `company` in the
 * folder every Bot reads, `fixed` when it is built in or in a folder a person set.
 */
export type SkillPlace = "own" | "installed" | "company" | "fixed";

/** A file beside a skill's SKILL.md: its path in the skill (`scripts/fetch.py`) and its text. */
export interface SkillFile {
  path: string;
  content: string;
}

/** The files beside SKILL.md a change touched, at one end of it: each one's text, null where none. */
export type SkillFilesAt = Record<string, string | null>;

/** A skill at one end of a change; a removed one carries what brings its files back. */
export interface SkillText {
  content: string;
  /** The files beside SKILL.md the change wrote or removed, when it touched any. */
  files?: SkillFilesAt;
  back?: { ledger: string } | { trash: string };
  /** When each Bot used it as it was removed, for those that had it off or always on. */
  uses?: Record<string, SkillUse>;
}

/** A change to a skill: no `before` for one that made it, no `after` for one that removed it. */
export interface SkillStep {
  /** The Bot whose own skill it is; null for the company's. */
  holder: string | null;
  before: SkillText | null;
  after: SkillText | null;
}

const run = promisify(execFile);
const writtenSchema = z.object({ success: z.literal(true), skill_md: z.string().min(1) });
const savedSchema = z.object({ success: z.literal(true) });
const FRONT = /^(---[ \t]*\r?\n)([\s\S]*?)(\r?\n---[ \t]*(?:\r?\n|$))/;
// Every change to a skill's files waits for the one before: a company skill's reaches every Bot.
const SKILLS = "*";

/**
 * A mark of the skill a person read, its SKILL.md and the files beside it, which a change names so it
 * never overwrites a newer one.
 */
export function skillVersion(
  content: string,
  files: readonly Pick<SkillFileEntry, "path" | "digest">[] = [],
): string {
  const hash = createHash("sha256").update(content);
  for (const file of [...files].sort((a, b) => a.path.localeCompare(b.path)))
    hash.update(`\0${file.path}\0${file.digest}`);
  return hash.digest("hex").slice(0, 16);
}

/** A new skill's SKILL.md. */
export const skillDocument = (name: string, description: string, body: string): string =>
  `---\n${stringifyYaml({ name, description }, { lineWidth: 0 })}---\n\n${body.trim()}\n`;

/** The description in a skill's front matter, whole; empty when it cannot be read. */
export function skillDescription(content: string): string {
  const yaml = parseDocument(FRONT.exec(content)?.[2] ?? "");
  const description = yaml.errors.length > 0 ? null : yaml.get("description");
  return typeof description === "string" ? description.trim() : "";
}

/** `content` with its description and text replaced, and everything else in its front matter kept. */
export function rewriteSkill(content: string, description: string, body: string): string {
  const front = FRONT.exec(content);
  const yaml = parseDocument(front?.[2] ?? "");
  if (!front || yaml.errors.length > 0) throw new SkillRefused("Its front matter cannot be read.");
  const [, open, , close = ""] = front;
  let head = front[2];
  if (skillDescription(content) !== description) {
    yaml.set("description", description);
    head = yaml.toString({ lineWidth: 0 }).trimEnd();
  }
  return `${open}${head}${close.trimEnd()}\n\n${body.trim()}\n`;
}

/** Runs a write Hermes may refuse with a reason a person can act on. */
async function refusable<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (error instanceof HermesApiError && error.status === 400)
      throw new SkillRefused(error.reason || "Hermes refused it.");
    throw error;
  }
}

const within = (root: string, path: string): boolean => {
  const rest = relative(root, path);
  return rest !== "" && !rest.startsWith("..") && !isAbsolute(rest);
};
const real = (path: string): Promise<string> => realpath(path).catch(() => path);

/** Whether a skill's file is in the profile, in the company's skills folder or elsewhere. */
async function rootOf(
  hub: HermesHub,
  profile: string,
  path: string,
): Promise<"profile" | "company" | "elsewhere"> {
  const file = await real(path);
  if (hub.workspace && within(await real(companySkillsFolder(hub.workspace)), file))
    return "company";
  return within(await real(join(profileFolder(hub.install, profile), "skills")), file)
    ? "profile"
    : "elsewhere";
}

const PLACE = { agent: "own", hub: "installed", bundled: "fixed", external: "fixed" } as const;

/**
 * A Bot's skill with its text, the files beside it, the folder that holds it, whose it is and the
 * version a change to it names.
 */
export async function readSkill(
  hub: HermesHub,
  profile: string,
  name: string,
): Promise<{
  skill: HermesSkill;
  content: string;
  files: SkillFileEntry[];
  version: string;
  path: string;
  place: SkillPlace;
}> {
  const skill = await findSkill(hub.api, profile, name);
  const file = await readSkillFile(hub.api, profile, name);
  const root = await rootOf(hub, profile, file.path);
  const path = await real(dirname(file.path));
  const files = await skillFileEntries(path);
  return {
    skill,
    content: file.content,
    files,
    version: skillVersion(file.content, files),
    path,
    place: root === "company" ? "company" : root === "profile" ? PLACE[skill.provenance] : "fixed",
  };
}

/**
 * A file's real path in a skill's folder (`folder`, itself real); refused outside the folders a skill
 * keeps its files in, or where a link leads out of the skill.
 */
async function fileIn(folder: string, path: string): Promise<string> {
  const segments = path.split("/");
  const [top] = segments;
  const file =
    segments.length > 1 &&
    SKILL_FILE_FOLDERS.some((each) => each === top) &&
    segments.every((segment) => PLAIN_SEGMENT.test(segment))
      ? await real(join(folder, path))
      : null;
  if (!file || !within(folder, file)) throw new SkillRefused(`${path} is not a file of a skill`);
  return file;
}

/** The text of one file beside a skill's SKILL.md. */
export async function readSkillText(
  hub: HermesHub,
  profile: string,
  name: string,
  path: string,
): Promise<string> {
  const { path: folder } = await readSkill(hub, profile, name);
  const text = await readText(await fileIn(folder, path)).catch(() => {
    throw new SkillUnknown(`${name} has no file ${path}`);
  });
  if (text === null) throw new SkillRefused(`${path} is not a text file`);
  return text;
}

/** What the files `paths` of the skill in `folder` hold now: each one's text, null where none. */
async function filesNow(folder: string, paths: readonly string[]): Promise<SkillFilesAt> {
  const now: SkillFilesAt = {};
  for (const path of paths) {
    const text = await readText(await fileIn(folder, path)).catch((error: unknown) => {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
      throw error;
    });
    // A change keeps both ends to undo it, so it does not write over a file it cannot keep as text.
    if (text === null) throw new SkillRefused(`${path} is not a text file`);
    now[path] = text ?? null;
  }
  return now;
}

/**
 * Writes a skill's SKILL.md (`content`; a new skill with `create`) and the files beside it as one
 * change, through Novogent's plugin, which runs Hermes's own skill writer: it scans each file and
 * leaves the skill as it was when one is refused.
 */
async function writeWithFiles(
  hub: HermesHub,
  profile: string,
  change: { name: string; content?: string; create?: boolean; files: SkillFilesAt },
): Promise<void> {
  const entries = Object.entries(change.files);
  await refusable(() =>
    // The profile goes in the body: as `?profile=` Hermes would hand the call to that profile's own
    // plugin host, where the plugin may not be on.
    hub.api.request("POST", `/api/plugins/${PLUGIN}/skills/write`, {
      body: {
        profile,
        name: change.name,
        content: change.content ?? null,
        create: change.create ?? false,
        write: entries.flatMap(([path, content]) => (content === null ? [] : [{ path, content }])),
        remove: entries.flatMap(([path, content]) => (content === null ? [path] : [])),
      },
      schema: savedSchema,
    }),
  );
}

/**
 * The files a change writes and removes, by path; {@link SkillRefused} for a path named twice.
 * Hermes refuses a change of more than 20 parts, SKILL.md included, with its own words.
 */
function filesOf(
  written: readonly SkillFile[] = [],
  removed: readonly string[] = [],
): SkillFilesAt {
  const files: SkillFilesAt = {};
  for (const [path, content] of [
    ...written.map((file) => [file.path, file.content] as const),
    ...removed.map((path) => [path, null] as const),
  ]) {
    if (path in files) throw new SkillRefused(`${path} is named twice`);
    files[path] = content;
  }
  return files;
}

/** What a Bot reads under a skill's name: the company's skill, another one, or none. */
export async function readsUnder(
  hub: HermesHub,
  profile: string,
  name: string,
): Promise<"company" | "other" | "none"> {
  const file = await readSkillFile(hub.api, profile, name).catch((error: unknown) => {
    if (error instanceof HermesApiError && error.status === 404) return null;
    throw error;
  });
  if (!file) return "none";
  return (await rootOf(hub, profile, file.path)) === "company" ? "company" : "other";
}

/** Sets when a Bot uses a skill of this name, whether or not it can read one now. */
const switchUse = (hub: HermesHub, profile: string, name: string, use: SkillUse): Promise<void> =>
  inTurn(profile, () => writeSkillUse(hub.api, profile, name, use));

/** Runs `each` for every Bot, and fails when it did not reach one. */
async function everyBot(hub: HermesHub, each: (profile: string) => Promise<void>): Promise<void> {
  const missed = await forEveryBot(hub, each);
  if (missed.length > 0) throw new Error(`Not reached: ${missed.join(", ")}`);
}

/** The names of the company's skills. */
export async function companySkillNames(hub: HermesHub): Promise<Set<string>> {
  if (!hub.workspace) return new Set();
  return new Set((await skillFolders(companySkillsFolder(hub.workspace))).keys());
}

/** Runs one of Hermes's commands on the profile's skill `name`; its own words are the refusal. */
async function command(
  hub: HermesHub,
  profile: string,
  args: readonly string[],
  name: string,
): Promise<void> {
  assertProfileName(profile);
  if (name.startsWith("-")) throw new SkillFixed(`${name} would read as an option`);
  await run(hub.install.bin, ["-p", profile, ...args, name], {
    env: hermesProcessEnv(hub.install),
    timeout: 60_000,
    maxBuffer: 1 << 20,
  }).catch((error: unknown) => {
    const said =
      error instanceof Error && "stdout" in error && typeof error.stdout === "string"
        ? error.stdout.replace(/^curator:\s*/, "").trim()
        : "";
    throw said ? new SkillRefused(said) : error;
  });
}

/** Lets the chats that read a changed skill read it again: one Bot's, or everyone's. */
const tell = (hub: HermesHub, holder: string | null): Promise<unknown> =>
  holder ? refreshPromptsAfterSave(hub, holder) : refreshEveryPrompt(hub);

type WritablePlace = "own" | "company";

const creationConfig = z.object({
  skills: z.object({ create_dir: z.string().nullish() }).nullish(),
});

/** The review Bot may write into the company folder. Check before changing even its index. */
async function checkDestination(
  hub: HermesHub,
  profile: string,
  name: string,
  expected: WritablePlace,
) {
  const config = await hub.api.request("GET", "/api/config", { profile, schema: creationConfig });
  const home = await real(resolve(profileFolder(hub.install, profile)));
  const folder = await real(resolve(home, config.skills?.create_dir?.trim() || "skills"));
  const company = hub.workspace && (await real(companySkillsFolder(hub.workspace)));
  const place = folder === company ? "company" : folder === join(home, "skills") ? "own" : "fixed";
  if (place !== expected || !within(folder, await real(join(folder, name))))
    throw new SkillFixed(name);
}

interface WriteGuard {
  place: WritablePlace;
  actor: "bot" | "person";
  version?: string;
}

/** A skill can move between reading its detail and acquiring the shared write lock. */
function checkWrite(
  { place, skill, version }: Awaited<ReturnType<typeof readSkill>>,
  guard?: WriteGuard,
) {
  if (!guard) return;
  const { name } = skill;
  if (place !== guard.place || (skill.locked && guard.actor === "bot")) throw new SkillFixed(name);
  if (guard.version !== undefined && guard.version !== version) throw new SkillChanged(name);
}

/**
 * Writes a new skill, used when it fits the work, from the next turn, with the files beside its
 * SKILL.md (the scripts its steps run, the references they read). It is the Bot's own; the review
 * Bot writes into the company's skills folder, so a skill written there is every Bot's.
 */
export function createSkill(
  hub: HermesHub,
  profile: string,
  written: { name: string; description: string; body: string; files?: readonly SkillFile[] },
  expected?: WritablePlace,
): Promise<SkillStep> {
  return inTurn(SKILLS, async () => {
    const { name, description, body } = written;
    const files = filesOf(written.files);
    const held = (await listSkills(hub.api, profile)).some((each) => each.name === name);
    if (held || (await companySkillNames(hub)).has(name)) throw new SkillTaken(name);
    if (expected) await checkDestination(hub, profile, name, expected);
    // Hermes refuses a description wider than the Bot's own list of skills shows.
    await widenSkillIndex(hub, profile);
    const content = skillDocument(name, description, body);
    let skillMd: string;
    if (Object.keys(files).length > 0) {
      await writeWithFiles(hub, profile, { name, content, create: true, files });
      skillMd = (await readSkillFile(hub.api, profile, name)).path;
    } else {
      const made = await refusable(() =>
        hub.api.request("POST", "/api/skills", {
          profile,
          body: { name, content },
          schema: writtenSchema,
        }),
      );
      skillMd = made.skill_md;
    }
    const holder = (await rootOf(hub, profile, skillMd)) === "company" ? null : profile;
    // An earlier skill of this name may have left it turned off.
    if (holder) await switchUse(hub, holder, name, "needed");
    else
      await everyBot(hub, async (bot) => {
        if ((await readsUnder(hub, bot, name)) === "company")
          await switchUse(hub, bot, name, "needed");
      });
    await tell(hub, holder);
    const touched = Object.keys(files).length > 0;
    return { holder, before: null, after: touched ? { content, files } : { content } };
  });
}

/** Replaces a skill's whole text and writes or removes `files`, for every Bot that reads it. */
async function replaceText(
  hub: HermesHub,
  profile: string,
  name: string,
  next: (content: string, version: string) => string,
  files: SkillFilesAt = {},
  guard?: WriteGuard,
): Promise<SkillStep> {
  const current = await readSkill(hub, profile, name);
  checkWrite(current, guard);
  const { content, version, path, place } = current;
  if (place !== "own" && place !== "company") throw new SkillFixed(`${name} is not written here`);
  const after = next(content, version);
  const paths = Object.keys(files);
  const filesBefore = await filesNow(path, paths);
  if (paths.length > 0)
    await writeWithFiles(hub, profile, {
      name,
      ...(after === content ? {} : { content: after }),
      files,
    });
  else
    await refusable(() =>
      hub.api.request("PUT", "/api/skills/content", {
        profile,
        body: { name, content: after },
        schema: savedSchema,
      }),
    );
  const holder = place === "company" ? null : profile;
  await tell(hub, holder);
  if (paths.length === 0) return { holder, before: { content }, after: { content: after } };
  return {
    holder,
    before: { content, files: filesBefore },
    after: { content: after, files },
  };
}

/**
 * Changes a Bot's own skill or a company one, and writes or removes files beside its SKILL.md, when
 * the skill still is as `version` names it.
 */
export function saveSkill(
  hub: HermesHub,
  profile: string,
  saved: {
    name: string;
    description: string;
    body: string;
    version: string;
    files?: readonly SkillFile[];
    remove?: readonly string[];
  },
  guard?: WriteGuard,
): Promise<SkillStep> {
  return inTurn(SKILLS, () =>
    replaceText(
      hub,
      profile,
      saved.name,
      (content, version) => {
        if (version !== saved.version) throw new SkillChanged(saved.name);
        return rewriteSkill(content, saved.description, saved.body);
      },
      filesOf(saved.files, saved.remove),
      guard,
    ),
  );
}

/**
 * Takes a removed skill's name off the Bots' lists and returns what they said: one left on would be
 * looked for in every chat, and one left off would hide a new skill the Bot learns under that name.
 */
async function forgetUses(
  hub: HermesHub,
  bots: string[],
  name: string,
): Promise<Record<string, SkillUse>> {
  const uses: Record<string, SkillUse> = {};
  for (const bot of bots) {
    const use = await readSkillUse(hub.api, bot, name);
    if (use === "needed") continue;
    uses[bot] = use;
    await switchUse(hub, bot, name, "needed");
  }
  return uses;
}

async function takeAway(
  hub: HermesHub,
  profile: string,
  name: string,
  guard?: WriteGuard,
): Promise<SkillStep> {
  const current = await readSkill(hub, profile, name);
  checkWrite(current, guard);
  const { skill, content, path, place } = current;
  if (place === "company") {
    const root = await real(hub.workspace ?? "");
    const id = await trash(hub.api, relative(root, path).split(sep).join("/"));
    const readers: string[] = [];
    // The name may stand for a Bot's own skill, whose switch is not this one's.
    await everyBot(hub, async (bot) => {
      if ((await readsUnder(hub, bot, name)) === "none") readers.push(bot);
    });
    const uses = await forgetUses(hub, readers, name);
    await tell(hub, null);
    return { holder: null, before: { content, back: { trash: id }, uses }, after: null };
  }
  if (place !== "own") throw new SkillFixed(`${name} is not written here`);
  // A lock holds the Bot back from changing it, and Hermes's archive with it.
  if (skill.locked)
    await hub.api.request("PUT", "/api/skills/lock", {
      profile,
      body: { name, locked: false },
      schema: z.object({ ok: z.literal(true) }),
    });
  await command(hub, profile, ["curator", "archive"], name);
  const uses = await forgetUses(hub, [profile], name);
  await tell(hub, profile);
  const [newest] = await skillChanges(hub, profile, 1);
  const back =
    newest?.kind === "removed" && newest.undoable ? { back: { ledger: newest.id } } : undefined;
  return { holder: profile, before: { content, uses, ...back }, after: null };
}

/** Removes a Bot's own skill, or a company one from every Bot. */
export function removeSkill(
  hub: HermesHub,
  profile: string,
  name: string,
  guard?: WriteGuard,
): Promise<SkillStep> {
  return inTurn(SKILLS, () => takeAway(hub, profile, name, guard));
}

/** A Bot that reads the company's skill of this name, to reach it through. */
export async function readerOf(hub: HermesHub, name: string): Promise<string> {
  for (const bot of await hub.listBots())
    if ((await readsUnder(hub, bot.name, name)) === "company") return bot.name;
  throw new SkillChanged(name);
}

async function bringBack(hub: HermesHub, name: string, step: SkillStep): Promise<SkillStep> {
  const { holder, before } = step;
  if (!before?.back) throw new SkillChanged(name);
  const taken = holder
    ? (await readsUnder(hub, holder, name)) !== "none"
    : (await companySkillNames(hub)).has(name);
  if (taken) throw new SkillTaken(name);
  // A Bot deleted since is skipped, and the rest are off before the skill is there to be read.
  const bots = new Set((await hub.listBots()).map((bot) => bot.name));
  const uses = Object.entries(before.uses ?? {}).filter(([bot]) => bots.has(bot));
  for (const [bot, use] of uses) await switchUse(hub, bot, name, use);
  if ("trash" in before.back) await restore(hub.api, before.back.trash);
  else if (holder) await undoSkillChange(hub, holder, before.back.ledger);
  await tell(hub, holder);
  return { holder, before: null, after: { content: before.content } };
}

/**
 * Takes a change back, as a change of its own. {@link SkillChanged} when the skill is no longer as
 * the change left it, so nobody's later words are lost.
 */
export function undoSkillStep(hub: HermesHub, name: string, step: SkillStep): Promise<SkillStep> {
  return inTurn(SKILLS, async () => {
    const { holder, before, after } = step;
    if (!after) return bringBack(hub, name, step);
    const profile = holder ?? (await readerOf(hub, name));
    const now = await readSkill(hub, profile, name);
    if (now.content !== after.content || now.place !== (holder ? "own" : "company"))
      throw new SkillChanged(name);
    const touched = Object.entries(after.files ?? {});
    const filesThen = await filesNow(
      now.path,
      touched.map(([path]) => path),
    );
    if (touched.some(([path, content]) => filesThen[path] !== content))
      throw new SkillChanged(name);
    return before
      ? replaceText(hub, profile, name, () => before.content, before.files)
      : takeAway(hub, profile, name);
  });
}

/** How another Bot stands to a skill; `other` when it has a different one of the same name. */
export interface SkillReader {
  id: string;
  use: SkillUse;
  other: boolean;
}

/**
 * Who besides this Bot uses its skill, and whether a Bot made later starts with it on. Null for a
 * skill other Bots cannot be given: built in, or from a folder a person set.
 */
export async function skillReaders(
  hub: HermesHub,
  profile: string,
  name: string,
): Promise<{ newBots: boolean; bots: SkillReader[] } | null> {
  const { path, place } = await readSkill(hub, profile, name);
  if (place === "fixed") return null;
  const found = new Map<string, SkillReader>();
  await everyBot(hub, async (id) => {
    if (id === profile) return;
    const reads = await readsUnder(hub, id, name);
    const use = reads === "company" ? await readSkillUse(hub.api, id, name) : "off";
    found.set(id, { id, use, other: reads === "other" });
  });
  return {
    newBots: place === "company" && !(await isForChosenBots(path)),
    bots: (await hub.listBots()).flatMap((bot) => found.get(bot.name) ?? []),
  };
}

/** Moves a folder, to another disk too. */
async function moveFolder(from: string, to: string): Promise<void> {
  await mkdir(dirname(to), { recursive: true });
  await rename(from, to).catch(async (error: unknown) => {
    if (!(error instanceof Error && "code" in error && error.code === "EXDEV")) throw error;
    await cp(from, to, { recursive: true, verbatimSymlinks: true, errorOnExist: true });
    await rm(from, { recursive: true, force: true });
  });
}

/** Moves a Bot's own or installed skill to the company's, off for every Bot but it and `to`. */
async function moveToCompany(
  hub: HermesHub,
  profile: string,
  name: string,
  to: readonly string[],
  from: { path: string; place: SkillPlace },
): Promise<void> {
  if (!hub.workspace) throw new SkillFixed("There is no working folder");
  const mine = await real(join(profileFolder(hub.install, profile), "skills"));
  const target = join(await real(companySkillsFolder(hub.workspace)), relative(mine, from.path));
  const occupied = await access(target).then(
    () => true,
    () => false,
  );
  if (occupied || (await companySkillNames(hub)).has(name)) throw new SkillTaken(name);
  // Off before the folder arrives, so no Bot outside the choice sees the skill even for a moment.
  const turnedOff = new Map<string, SkillUse>();
  try {
    await everyBot(hub, async (bot) => {
      if (bot === profile || to.includes(bot)) return;
      if ((await readsUnder(hub, bot, name)) === "other") return;
      const use = await readSkillUse(hub.api, bot, name);
      if (use === "off") return;
      turnedOff.set(bot, use);
      await switchUse(hub, bot, name, "off");
    });
    await moveFolder(from.path, target);
  } catch (error) {
    for (const [bot, use] of turnedOff) await switchUse(hub, bot, name, use).catch(() => undefined);
    throw error;
  }
  await writeFile(join(target, CHOSEN_BOTS), "");
  // Its files left the profile; this takes it off Hermes's list of what it installed there.
  if (from.place === "installed")
    await command(hub, profile, ["skills", "uninstall", "--yes"], name);
}

/**
 * Turns a skill on for other Bots. A Bot's own or installed skill becomes the company's first: one
 * folder every Bot reads, off for the Bots not named and for Bots made later.
 */
export function shareSkill(
  hub: HermesHub,
  profile: string,
  name: string,
  to: readonly string[],
): Promise<void> {
  return inTurn(SKILLS, async () => {
    const at = await readSkill(hub, profile, name);
    if (at.place === "fixed") throw new SkillFixed(`${name} cannot be used by other Bots`);
    for (const bot of to)
      if ((await readsUnder(hub, bot, name)) === "other") throw new SkillTaken(name);
    if (at.place !== "company") await moveToCompany(hub, profile, name, to, at);
    for (const bot of to) {
      if ((await readSkillUse(hub.api, bot, name)) === "off")
        await switchUse(hub, bot, name, "needed");
      await refreshPromptsAfterSave(hub, bot);
    }
  });
}

/**
 * Puts a whole skill folder among the company's skills, on for `bots` and off for every other Bot
 * and for Bots made later. A company skill of this name is left as it is and only turned on for them.
 * {@link SkillTaken} when one of them reads another skill under the name.
 */
export function addCompanySkill(
  hub: HermesHub,
  name: string,
  files: readonly { path: string; content: string }[],
  bots: readonly string[],
): Promise<void> {
  return inTurn(SKILLS, async () => {
    if (!hub.workspace) throw new SkillFixed("There is no working folder");
    if (!PLAIN_SEGMENT.test(name)) throw new SkillRefused(`${name} is not a folder's name`);
    const odd = files.find(
      ({ path }) => !path.split("/").every((segment) => PLAIN_SEGMENT.test(segment)),
    );
    if (odd) throw new SkillRefused(`${odd.path} is not a file of a skill`);
    for (const bot of bots)
      if ((await readsUnder(hub, bot, name)) === "other") throw new SkillTaken(name);
    if (!(await companySkillNames(hub)).has(name)) {
      const root = companySkillsFolder(hub.workspace);
      await mkdir(root, { recursive: true });
      // Off before the folder arrives, so no Bot outside the choice sees the skill even for a moment.
      await everyBot(hub, async (bot) => {
        if (!bots.includes(bot) && (await readsUnder(hub, bot, name)) === "none")
          await switchUse(hub, bot, name, "off");
      });
      // Written beside its place and moved in whole, so no Bot reads half a skill.
      const staged = join(root, `.${name}-${process.pid}`);
      await rm(staged, { recursive: true, force: true });
      for (const { path, content } of files) {
        await mkdir(dirname(join(staged, path)), { recursive: true });
        await writeFile(join(staged, path), content);
      }
      await writeFile(join(staged, CHOSEN_BOTS), "");
      await rename(staged, join(root, name));
    }
    for (const bot of bots) {
      await widenSkillIndex(hub, bot);
      if ((await readSkillUse(hub.api, bot, name)) === "off")
        await switchUse(hub, bot, name, "needed");
      await refreshPromptsAfterSave(hub, bot);
    }
  });
}

/** Whether a Bot made from now on starts with a company skill on. */
export function setSkillForNewBots(
  hub: HermesHub,
  profile: string,
  name: string,
  on: boolean,
): Promise<void> {
  return inTurn(SKILLS, async () => {
    const { path, place } = await readSkill(hub, profile, name);
    if (place !== "company") throw new SkillFixed(`${name} is not the company's`);
    if (on) await rm(join(path, CHOSEN_BOTS), { force: true });
    else await writeFile(join(path, CHOSEN_BOTS), "");
  });
}

/**
 * Makes every skill in a Bot's profile the company's, so a Bot made like it reads the same folders
 * instead of getting copies. One whose name the company already uses stays in the profile.
 */
export async function shareForNewBot(hub: HermesHub, profile: string): Promise<void> {
  for (const skill of await listSkills(hub.api, profile)) {
    if (skill.provenance !== "agent" && skill.provenance !== "hub") continue;
    await shareSkill(hub, profile, skill.name, []).catch((error: unknown) => {
      if (!(error instanceof SkillTaken || error instanceof SkillFixed)) throw error;
    });
  }
}
