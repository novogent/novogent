import { access, lstat, readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import { parse as parseYaml } from "yaml";
import { z } from "zod";

// Skills on the server's disk: a skill is a folder holding a SKILL.md, in a Bot's profile or in the
// company's skills folder.

const FILE_MAX_BYTES = 1 << 20;
/** How many folders deep a skill or its files are looked for. */
export const WALK_DEPTH = 6;
// A segment never starts with a dot, so neither `..` nor a hidden file or folder gets through.
export const PLAIN_SEGMENT = /^[\w][\w. -]{0,127}$/;

const UTF8 = new TextDecoder("utf-8", { fatal: true });

/** A file's text, or null when it is larger than a template file may be or is not text. */
export async function readText(path: string): Promise<string | null> {
  const info = await lstat(path);
  if (!info.isFile() || info.size > FILE_MAX_BYTES) return null;
  try {
    return UTF8.decode(await readFile(path));
  } catch {
    return null;
  }
}

const text = z.string().nullish();
const frontmatterSchema = z.object({ name: text, description: text });

/** A SKILL.md's own name and description, from its front matter when it has one. */
export function skillFacts(content: string): { name: string | null; description: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
  if (!match?.[1]) return { name: null, description: "" };
  try {
    const facts = frontmatterSchema.safeParse(parseYaml(match[1]));
    return facts.success
      ? { name: facts.data.name?.trim() || null, description: facts.data.description?.trim() ?? "" }
      : { name: null, description: "" };
  } catch {
    return { name: null, description: "" };
  }
}

/** Each skill folder under `root` (one holding a SKILL.md), by the skill's own name. */
export async function skillFolders(
  root: string,
  rel = "",
  depth = 0,
): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  if (depth > WALK_DEPTH) return found;
  const entries = await readdir(join(root, rel), { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isDirectory() || !PLAIN_SEGMENT.test(entry.name)) continue;
    const childRel = rel ? `${rel}/${entry.name}` : entry.name;
    const skill = await readText(join(root, childRel, "SKILL.md")).catch(() => null);
    if (skill === null) {
      for (const [name, folder] of await skillFolders(root, childRel, depth + 1)) {
        if (!found.has(name)) found.set(name, folder);
      }
    } else {
      found.set(skillFacts(skill).name ?? entry.name, childRel);
    }
  }
  return found;
}

/**
 * The working folder's folder of the company's know-how. Every Bot reads its skills
 * (`skills.external_dirs`), each on or off for the Bot, and the review Bot writes its new ones there
 * (`skills.create_dir`), so what the nightly review learns reaches every Bot.
 */
export const COMPANY_SKILLS_FOLDER = "skills";

/** The company's know-how folder for a working folder. */
export const companySkillsFolder = (workspace: string): string =>
  join(resolve(workspace), COMPANY_SKILLS_FOLDER);

/** The file in a company skill's folder that says it is for chosen Bots: a new Bot starts with it off. */
export const CHOSEN_BOTS = ".novogent-chosen-bots";

/** Whether a company skill is for chosen Bots, by its folder. */
export const isForChosenBots = (folder: string): Promise<boolean> =>
  access(join(folder, CHOSEN_BOTS)).then(
    () => true,
    () => false,
  );

/** The company's skills a new Bot starts without. */
export async function skillsForChosenBots(root: string): Promise<string[]> {
  const names: string[] = [];
  for (const [name, path] of await skillFolders(root))
    if (await isForChosenBots(join(root, path))) names.push(name);
  return names;
}
