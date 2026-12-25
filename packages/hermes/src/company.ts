import { chmod, mkdir, realpath, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import type { HermesApi } from "./api";
import { setFileSnapshots } from "./checkpoints";
import { writeInOrder } from "./file-writes";
import type { HermesHub } from "./hub";
import { hermesRoot } from "./install";
import { assertProfileName } from "./profile-name";
import { refreshPrompts, refreshPromptsAfterSave } from "./profiles";
import { PLUGIN } from "./plugin-links";
import { companySkillsFolder, skillsForChosenBots } from "./skill-files";
import { keepInUse } from "./skills";

// What the company layer puts in the company's Hermes (ADR-024): files in `novogent/` under the
// Hermes root that Novogent's Hermes plugin reads in every profile, and each Bot's approval mode.

/**
 * The files Novogent's Hermes plugin reads: the policy, the company's goals and the directory of
 * what each Bot keeps for every prompt, each Bot's place in the organization and how people rated
 * its cards for that Bot's prompt,
 * whether its send check holds a send to someone outside and looks at what a send names, whether
 * Bots work only on their own
 * computer, what they never do, which Bots keep out of a group's turns, the working folder each Bot
 * keeps its files in, and the channel to the server.
 */
export type CompanyFile =
  | "operating-policy.md"
  | "conduct.md"
  | "goals.md"
  | "directory.md"
  | "held-sends.json"
  | "check-sends.json"
  | "work-place.json"
  | "group-holds.json"
  | "plans-only.json"
  | "never.json"
  | "authority.json"
  | "card-ratings.json"
  | "roles.json"
  | "memory.json"
  | "workspace.json"
  | "server.json";

/** Where the plugin finds a company file; the root is shared by every profile of the installation. */
export const companyFilePath = (hub: HermesHub, name: CompanyFile): string =>
  join(hermesRoot(hub.install), "novogent", name);

/**
 * Writes a company file whole, through a rename so the plugin never reads half of it. The channel
 * file holds the server's token, so only this OS user may read it.
 */
export async function writeCompanyFile(
  hub: HermesHub,
  name: CompanyFile,
  content: string,
): Promise<void> {
  const path = companyFilePath(hub, name);
  await writeInOrder(path, () => publish(hub, name, path, content));
}

async function publish(hub: HermesHub, name: CompanyFile, path: string, content: string) {
  const folder = join(hermesRoot(hub.install), "novogent");
  await mkdir(folder, { recursive: true, mode: 0o700 });
  // Whoever may write here could put a channel file of their own in place of the server's.
  await chmod(folder, 0o700);
  const staged = `${path}.${process.pid}.tmp`;
  const mode = name === "server.json" ? 0o600 : 0o644;
  await writeFile(staged, content, { encoding: "utf8", mode });
  await chmod(staged, mode);
  await rename(staged, path);
}

export type ApprovalMode = "off" | "smart" | "manual";

const approvalsSchema = z.object({
  approvals: z.object({ mode: z.unknown() }).nullish().catch(null),
});

/**
 * Sets the Bot's Hermes approval mode (`approvals.mode`), unless it stands already. Hermes
 * deep-merges the body into the profile's config, so nothing else changes; the next dangerous
 * command follows it.
 */
export async function setApprovalMode(
  api: Pick<HermesApi, "request">,
  profile: string,
  mode: ApprovalMode,
): Promise<void> {
  assertProfileName(profile);
  const { approvals } = await api.request("GET", "/api/config", {
    profile,
    schema: approvalsSchema,
  });
  // YAML reads a bare `off` as false.
  if (approvals && (approvals.mode === false ? "off" : approvals.mode) === mode) return;
  await api.request("PUT", "/api/config", {
    profile,
    body: { config: { approvals: { mode } } },
    schema: z.object({ ok: z.literal(true) }),
  });
}

/** How many Bots one company-wide change works on at once; each is a Hermes process or call. */
const AT_ONCE = 4;

/** Runs `each` for every Bot, a few at a time; returns the Bots it failed for, by name. */
export async function forEveryBot(
  hub: HermesHub,
  each: (profile: string) => Promise<void>,
): Promise<string[]> {
  const names = (await hub.listBots()).map((profile) => profile.name);
  const failed: string[] = [];
  let next = 0;
  const worker = async () => {
    while (next < names.length) {
      const name = names[next++] as string;
      await each(name).catch(() => failed.push(name));
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, names.length) }, worker));
  return failed.sort();
}

/**
 * Asks every Bot's continuing sessions to rebuild their prompt, so the plugin's section with the
 * new policy reaches the next turn. Returns the Bots that could not be asked.
 */
export function refreshEveryPrompt(hub: HermesHub): Promise<string[]> {
  return forEveryBot(hub, (profile) => refreshPrompts(hub, profile));
}

const suggestionsSchema = z.object({
  display: z.object({ prompt_suggestions: z.boolean().nullish() }).nullish(),
  cron: z.object({ proactive: z.boolean().nullish() }).nullish(),
});

/**
 * Turns off what Hermes suggests by itself and Novogent has its own way for. After each turn Hermes
 * predicts a person's next message (`display.prompt_suggestions`) with one more request to the Bot's
 * model, for ghost text Novogent's composer does not show. It also tells a Bot to propose scheduled
 * jobs with its own tool (`cron.proactive`, since 1.1.0), which makes no routine here: Novogent's
 * guide says when a Bot suggests one.
 */
export async function noHermesSuggestions(
  api: Pick<HermesApi, "request">,
  profile: string,
): Promise<void> {
  assertProfileName(profile);
  const config = await api.request("GET", "/api/config", { profile, schema: suggestionsSchema });
  if (config.display?.prompt_suggestions === false && config.cron?.proactive === false) return;
  await api.request("PUT", "/api/config", {
    profile,
    body: { config: { display: { prompt_suggestions: false }, cron: { proactive: false } } },
    schema: z.object({ ok: z.literal(true) }),
  });
}

/**
 * How many characters of a skill's description a Bot reads in its list of skills
 * (`skills.index_desc_limit`), which is what it chooses a skill by. Hermes's default of 60 holds what
 * a skill is and cuts off when to use it; Hermes also refuses a new description past this width.
 */
export const SKILL_INDEX_WIDTH = 200;

const indexWidthSchema = z.object({
  skills: z.object({ index_desc_limit: z.number().nullish() }).nullish(),
});

/** Gives one Bot's list of skills Novogent's width, from its continuing chats' next turn. */
export async function widenSkillIndex(hub: HermesHub, profile: string): Promise<void> {
  assertProfileName(profile);
  const config = await hub.api.request("GET", "/api/config", { profile, schema: indexWidthSchema });
  if (config.skills?.index_desc_limit === SKILL_INDEX_WIDTH) return;
  await hub.api.request("PUT", "/api/config", {
    profile,
    body: { config: { skills: { index_desc_limit: SKILL_INDEX_WIDTH } } },
    schema: z.object({ ok: z.literal(true) }),
  });
  await refreshPromptsAfterSave(hub, profile);
}

/** Keeps every Bot's list of skills at that width; returns the Bots it did not reach. */
export function keepWideSkillIndex(hub: HermesHub): Promise<string[]> {
  return forEveryBot(hub, (profile) => widenSkillIndex(hub, profile));
}

/**
 * Novogent's guide, the plugin's one skill (`hermes-plugin/skills/guide`): how a Bot works in
 * Novogent, and which of its references to read before which work.
 */
export const GUIDE_SKILL = `${PLUGIN}:guide`;

const pluginsSchema = z.object({
  plugins: z
    .object({
      enabled: z.array(z.string()).nullish().catch(null),
      disabled: z.array(z.string()).nullish().catch(null),
    })
    .nullish()
    .catch(null),
});

/**
 * What the profile's settings say of Novogent's plugin: `off` only where somebody turned it off,
 * which Hermes keeps in a list of its own, and `unset` where nobody chose.
 */
export async function pluginChoice(
  hub: HermesHub,
  profile: string,
): Promise<"on" | "off" | "unset"> {
  assertProfileName(profile);
  const { plugins } = await hub.api.request("GET", "/api/config", {
    profile,
    schema: pluginsSchema,
  });
  if (plugins?.disabled?.includes(PLUGIN)) return "off";
  return plugins?.enabled?.includes(PLUGIN) ? "on" : "unset";
}

/**
 * Keeps the guide in every conversation of a Bot that has Novogent's plugin; a Bot without it cannot
 * read the skill, and Hermes would tell its every session that one is missing.
 */
export async function keepGuide(hub: HermesHub, profile: string): Promise<void> {
  await keepInUse(hub, profile, GUIDE_SKILL, (await pluginChoice(hub, profile)) === "on");
}

/** Keeps the guide with every Bot under the company; returns the Bots it did not reach. */
export function keepEveryGuide(hub: HermesHub): Promise<string[]> {
  return forEveryBot(hub, (profile) => keepGuide(hub, profile));
}

/** Keeps Hermes's own suggestions off for every Bot; returns the Bots it did not reach. */
export function keepNoHermesSuggestions(hub: HermesHub): Promise<string[]> {
  return forEveryBot(hub, (profile) => noHermesSuggestions(hub.api, profile));
}

/** Writes one approval mode to every Bot's Hermes setting; returns the Bots it did not reach. */
export function setEveryApprovalMode(hub: HermesHub, mode: ApprovalMode): Promise<string[]> {
  return forEveryBot(hub, (profile) => setApprovalMode(hub.api, profile, mode));
}

/** Turns every Bot's file snapshots on or off; returns the Bots it did not reach. */
export function setEveryFileSnapshots(hub: HermesHub, on: boolean): Promise<string[]> {
  return forEveryBot(hub, (profile) => setFileSnapshots(hub.api, profile, on));
}

const skillsConfigSchema = z.object({
  skills: z
    .object({
      external_dirs: z.array(z.string()).nullish(),
      create_dir: z.string().nullish(),
      disabled: z.array(z.string()).nullish().catch(null),
    })
    .nullish(),
});

/**
 * Hermes's skill about itself: how a person runs Hermes from its terminal, desktop app and dashboard.
 * A Bot's people use Novogent, so the skill would send them to screens and commands they never see.
 */
const HERMES_OWN_SKILL = "hermes-agent";

/**
 * Puts one Bot on the company's know-how; folders and a skill folder a person set stay as they
 * are, and a Bot that stopped being the review Bot writes new skills into its own profile again. A
 * Bot that joins now starts with the skills meant for chosen Bots and Hermes's skill about itself
 * off; a person turns them on again on its page.
 */
export async function joinCompanySkills(
  hub: HermesHub,
  profile: string,
  reviewBot: string | null,
  duplicateOf?: string,
): Promise<void> {
  const workspace = hub.workspace;
  if (!workspace) return;
  await mkdir(companySkillsFolder(workspace), { recursive: true });
  // The real path, so a working folder reached through a link is still one entry.
  const folder = await realpath(companySkillsFolder(workspace));
  const config = await hub.api.request("GET", "/api/config", {
    profile,
    schema: skillsConfigSchema,
  });
  const listed = config.skills?.external_dirs ?? [];
  const dirs: string[] = [];
  for (const dir of listed) {
    const real = await realpath(dir).catch(() => dir);
    if (dir === folder || real !== folder) dirs.push(dir);
  }
  const create = config.skills?.create_dir ?? "";
  const writes = profile === reviewBot && (create === "" || create === folder);
  const nextCreate = writes ? folder : create === folder ? "" : create;
  // The folder the Bot writes to is read already; listing it twice would shadow each skill.
  const nextDirs =
    nextCreate === folder
      ? dirs.filter((dir) => dir !== folder)
      : dirs.includes(folder)
        ? dirs
        : [...dirs, folder];
  if (
    nextCreate === create &&
    nextDirs.length === listed.length &&
    nextDirs.every((d, i) => d === listed[i])
  )
    return;
  const joins = create !== folder && dirs.length === listed.length && !dirs.includes(folder);
  const chosen = joins ? await skillsForChosenBots(folder) : [];
  // A local copy can inherit the source's choices. Never take a workspace path from an archive.
  const source =
    joins && duplicateOf
      ? await hub.api.request("GET", "/api/config", {
          profile: duplicateOf,
          schema: skillsConfigSchema,
        })
      : null;
  const off = joins
    ? [
        ...chosen.filter((name) => !source || source.skills?.disabled?.includes(name)),
        HERMES_OWN_SKILL,
      ]
    : [];
  const disabled = [...new Set([...(config.skills?.disabled ?? []), ...off])];
  await hub.api.request("PUT", "/api/config", {
    profile,
    body: {
      config: {
        skills: {
          external_dirs: nextDirs,
          create_dir: nextCreate,
          ...(off.length > 0 ? { disabled } : {}),
        },
      },
    },
    schema: z.object({ ok: z.literal(true) }),
  });
}

/** Puts every Bot on the company's know-how; returns the Bots it did not reach. */
export function keepCompanySkills(hub: HermesHub, reviewBot: string | null): Promise<string[]> {
  return forEveryBot(hub, (profile) => joinCompanySkills(hub, profile, reviewBot));
}
