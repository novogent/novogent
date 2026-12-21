import { createHash } from "node:crypto";
import { lstat, mkdir, mkdtemp, readdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { z } from "zod";

import type { HermesHub } from "./hub";
import {
  CHOSEN_BOTS,
  companySkillsFolder,
  PLAIN_SEGMENT,
  readText,
  SKILL_FILE_FOLDERS,
  skillFacts,
  skillFileEntries,
  skillFolders,
  WALK_DEPTH,
} from "./skill-files";
import { SkillChanged, SkillRefused, SkillTaken, skillVersion } from "./skill-writing";
import { inTurn } from "./skills";

// Hermes scans hidden directories too. Its distribution swap directory is explicitly excluded
// from skills.external_dirs discovery (agent/skill_utils.py).
const STAGING = ".hermes-dist";
const CACHE = "novogent-company";
const OWNER = ".novogent-skill-cache";
const DOCUMENT = "SKILL.md";
const digest = (content: string) => createHash("sha256").update(content).digest("hex");
const unsafe = () => new SkillRefused("The skill folder cannot be shared safely.");

const segment = (part: string) =>
  PLAIN_SEGMENT.test(part) &&
  !/[. ]$/.test(part) &&
  !/^(?:con|nul|prn|aux|com\d|lpt\d)(?:\.|$)/i.test(part);
const nameSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9._-]{0,63}$/)
  .refine(segment)
  .refine((name) => name !== "venv" && name !== "node_modules");
const privateName =
  /(?:^|[-_. ])(?:auth|credentials?|tokens?|secrets?|private|passwords?|api[-_]?key|id_rsa)(?:$|[-_. ])/i;
const supportPath = (path: string) => {
  const parts = path.split("/");
  return (
    parts.length >= 2 &&
    parts.length <= WALK_DEPTH + 1 &&
    SKILL_FILE_FOLDERS.some((dir) => dir !== "scripts" && dir === parts[0]) &&
    parts.every((part) => segment(part) && !privateName.test(part)) &&
    /\.(?:md|txt|rst|csv|tsv|json|yaml|yml|toml)$/i.test(path)
  );
};

// A companion may have Hermes's inline shell preprocessing switched on.
const privateText =
  /-----BEGIN [^\n]*PRIVATE KEY-----|(?:api[-_]?key|token|password|authorization|secret)["']?\s*[:=]\s*\S|https?:\/\/[^\s/:]+:[^\s/]+@/i;
const text = z.string().refine((value) => {
  if (
    Buffer.byteLength(value) > 1 << 20 ||
    value.startsWith("#!") ||
    /!`[^`\n]+`/.test(value) ||
    privateText.test(value)
  )
    return false;
  for (const char of value) {
    if (char < " " && !"\t\n\r".includes(char)) return false;
  }
  return Buffer.from(value).toString() === value;
});

export const skillBundle = z
  .strictObject({
    name: nameSchema,
    content: text,
    files: z
      .array(z.strictObject({ path: z.string().max(512).refine(supportPath), content: text }))
      .max(200),
    version: z.string().regex(/^[0-9a-f]{16}$/),
    newBots: z.boolean(),
  })
  .refine(
    ({ name, content, files, version }) =>
      skillFacts(content).name === name &&
      new Set(files.map(({ path }) => path.toLowerCase())).size === files.length &&
      skillVersion(
        content,
        files.map((file) => ({ path: file.path, digest: digest(file.content) })),
      ) === version,
  );
export type SkillBundle = z.infer<typeof skillBundle>;

async function directory(path: string) {
  const info = await lstat(path).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw error;
  });
  if (info && !info.isDirectory()) throw unsafe();
  return !!info;
}

async function plainFile(path: string) {
  const info = await lstat(path, { bigint: true });
  if (!info.isFile() || info.nlink !== 1n || (info.mode & 0o111n) !== 0n) throw unsafe();
  return info;
}

async function contents(path: string) {
  const result = await readText(path);
  if (result === null) throw unsafe();
  return result;
}

// skillFileEntries is a bounded listing for the editor. Before sending a revision, account for
// every entry, including ones the listing skips, and check that none changed during the read.
async function inventory(folder: string) {
  const files = new Map<string, string>();
  const visit = async (prefix: string, depth: number) => {
    const dir = join(folder, prefix);
    if (depth > WALK_DEPTH || !(await directory(dir))) throw unsafe();
    const entries = await readdir(dir, { withFileTypes: true });
    if (!entries.length) throw unsafe();
    for (const entry of entries) {
      const path = prefix ? prefix + "/" + entry.name : entry.name;
      if (entry.isDirectory()) {
        if (!segment(entry.name) || (!prefix && !SKILL_FILE_FOLDERS.some((top) => top === path)))
          throw unsafe();
        await visit(path, depth + 1);
        continue;
      }
      if (path !== DOCUMENT && path !== CHOSEN_BOTS && !supportPath(path)) throw unsafe();
      const info = await plainFile(join(folder, path));
      if (path === CHOSEN_BOTS && info.size !== 0n) throw unsafe();
      files.set(path, [info.dev, info.ino, info.size, info.ctimeNs].join(":"));
    }
  };
  await visit("", 0);
  return files;
}

/** Read an editable company skill or one being promoted from a Bot's own folder. */
export async function readBundle(folder: string, name: string): Promise<SkillBundle> {
  const before = await inventory(folder);
  const content = await contents(join(folder, DOCUMENT));
  const entries = await skillFileEntries(folder);
  const newBots = !before.has(CHOSEN_BOTS);
  if (entries.length + (newBots ? 1 : 2) !== before.size) throw unsafe();
  const files = [];
  for (const { path } of entries) files.push({ path, content: await contents(join(folder, path)) });
  const after = await inventory(folder);
  if (before.size !== after.size || [...before].some(([path, mark]) => after.get(path) !== mark))
    throw new SkillChanged(name);
  const bundle = skillBundle.safeParse({
    name,
    content,
    files,
    newBots,
    version: skillVersion(content, entries),
  });
  if (!bundle.success) throw unsafe();
  return bundle.data;
}

// A duplicate declared name, broken document or skipped folder must not turn a full revision
// into a partial one. Hermes also follows symlinks while indexing external directories.
async function catalog(root: string) {
  const documents = new Set<string>();
  async function visit(rel: string, depth: number) {
    if (depth > WALK_DEPTH + 1) throw unsafe();
    const entries = await readdir(join(root, rel), { withFileTypes: true });
    if (entries.some((entry) => entry.isSymbolicLink())) throw unsafe();
    if (entries.some((entry) => entry.name === DOCUMENT)) {
      await plainFile(join(root, rel, DOCUMENT));
      documents.add(rel);
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name === STAGING) continue;
      await visit(rel ? rel + "/" + entry.name : entry.name, depth + 1);
    }
  }
  await visit("", 0);
  const listed = await skillFolders(root);
  if (listed.size !== documents.size || [...listed.values()].some((dir) => !documents.has(dir)))
    throw unsafe();
  return listed;
}

async function skillsRoot(hub: HermesHub) {
  if (!hub.workspace || !(await directory(hub.workspace))) throw unsafe();
  return companySkillsFolder(hub.workspace);
}

export async function readCompanySkills(
  hub: HermesHub,
  localOnly?: Set<string>,
): Promise<SkillBundle[]> {
  const root = await skillsRoot(hub);
  if (!(await directory(root))) return [];
  const skills = [];
  const before = await catalog(root);
  for (const [name, rel] of before) {
    try {
      skills.push(await readBundle(join(root, rel), name));
    } catch (error) {
      // Keep host-only skills (scripts, local credentials) out of every transmitted revision.
      if (!(error instanceof SkillRefused) || !localOnly) throw error;
      localOnly.add(name);
    }
  }
  const after = await catalog(root);
  if (before.size !== after.size || [...before].some(([name, path]) => after.get(name) !== path))
    throw unsafe();
  return skills;
}

/** Only switches belonging to a managed cache may be retired by its next revision. */
export async function cachedNames(hub: HermesHub) {
  const root = await skillsRoot(hub);
  if (!(await directory(root))) return [];
  const target = join(root, CACHE);
  if (!(await ownedRevision(target))) return [];
  return [...(await catalog(target)).keys()];
}

function revision(bundles: SkillBundle[]) {
  const index = bundles
    .map(({ name, version, newBots }) => ({ name, version, newBots }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return digest(JSON.stringify(index));
}

/** Only a complete, unchanged generation belongs to us. A folder name alone proves nothing. */
async function ownedRevision(folder: string) {
  if (!(await directory(folder))) return null;
  const marker = join(folder, OWNER);
  const entries = await readdir(folder);
  if (!entries.includes(OWNER)) throw unsafe();
  await plainFile(marker);
  const present = [];
  for (const name of entries) {
    if (name !== OWNER) present.push(await readBundle(join(folder, name), name));
  }
  const version = revision(present);
  if ((await contents(marker)) !== version) throw unsafe();
  return version;
}

async function stage(folder: string, bundles: SkillBundle[], version: string) {
  await mkdir(folder);
  for (const { name, content, files, newBots } of bundles) {
    const skill = join(folder, name);
    await mkdir(skill);
    await writeFile(join(skill, DOCUMENT), content, { flag: "wx" });
    if (!newBots) await writeFile(join(skill, CHOSEN_BOTS), "", { flag: "wx" });
    for (const file of files) {
      const path = join(skill, file.path);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, file.content, { flag: "wx" });
    }
  }
  await writeFile(join(folder, OWNER), version, { flag: "wx" });
  if ((await ownedRevision(folder)) !== version) throw unsafe();
}

/** Publish a complete company revision in a companion's existing external skills folder. */
export async function applySkillCache(hub: HermesHub, bundles: SkillBundle[]): Promise<void> {
  const checked = z.array(skillBundle).safeParse(bundles);
  if (!checked.success) throw unsafe();
  const incoming = checked.data;
  const names = new Set(incoming.map(({ name }) => name));
  if (names.size !== incoming.length) throw unsafe();
  const root = await skillsRoot(hub);
  await inTurn(root, async () => {
    if (!(await directory(root))) {
      if (!incoming.length) return;
      await mkdir(root);
    }
    const target = join(root, CACHE);
    const previous = await ownedRevision(target);
    for (const [name, rel] of await catalog(root)) {
      if (names.has(name) && !rel.startsWith(CACHE + "/")) throw new SkillTaken(name);
    }
    const version = revision(incoming);
    if (previous === version || (!previous && !incoming.length)) return;
    const staging = join(root, STAGING);
    if (!(await directory(staging))) await mkdir(staging);
    const swap = await mkdtemp(join(staging, "novogent-"));
    const next = join(swap, "next");
    const backup = join(swap, "previous");
    let recover = false;
    try {
      await stage(next, incoming, version);
      if ((await ownedRevision(target)) !== previous) throw unsafe();
      if (previous) {
        await rename(target, backup);
        recover = true;
      }
      try {
        await rename(next, target);
      } catch (error) {
        if (recover) await rename(backup, target);
        recover = false;
        throw error;
      }
      recover = false;
    } finally {
      // On a failed rollback the previous generation is the only recoverable copy.
      if (!recover) await rm(swap, { recursive: true, force: true });
    }
  });
}
