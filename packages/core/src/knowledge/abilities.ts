import {
  SKILL_NEW_NAME_MAX,
  type Skill,
  type SkillOrigin,
  type ToolFamily,
  type ToolService,
  type ToolSetup,
} from "@novogent/api/schemas/abilities";

import { plainName } from "../bots/names.ts";
import { splitFrontMatter, unquoteYaml } from "../files/front-matter.ts";

/**
 * Tool families with Novogent's own words (translation keys `abilities.families.<key>`), each in
 * the group a screen shows it under. Keys are Hermes toolset names at 0.23.4; a toolset missing
 * here (a plugin's, a newer Hermes's) keeps Hermes's English title under "Outside services".
 */
const FAMILIES = {
  web: "work",
  browser: "work",
  terminal: "work",
  file: "work",
  code_execution: "work",
  computer_use: "work",
  vision: "media",
  video: "media",
  image_gen: "media",
  video_gen: "media",
  tts: "media",
  stt: "media",
  skills: "thinking",
  todo: "thinking",
  memory: "thinking",
  session_search: "thinking",
  context_engine: "thinking",
  clarify: "thinking",
  delegation: "thinking",
  kanban: "company",
  cronjob: "company",
  connections: "company",
  x_search: "outside",
  discord: "outside",
  discord_admin: "outside",
  a2a: "outside",
  spotify: "outside",
} as const;

export type ToolFamilyKey = keyof typeof FAMILIES;
export type ToolGroup = (typeof FAMILIES)[ToolFamilyKey];

/** The groups in the order a screen shows them. */
export const TOOL_GROUPS = [
  "work",
  "media",
  "thinking",
  "company",
  "outside",
] as const satisfies readonly ToolGroup[];

const isFamilyKey = (name: string): name is ToolFamilyKey => Object.hasOwn(FAMILIES, name);

/** The family's own words key, or null for a toolset Novogent has no words for. */
export function toolFamilyKey(name: string): ToolFamilyKey | null {
  return isFamilyKey(name) ? name : null;
}

export interface ToolGroupView {
  group: ToolGroup;
  families: (ToolFamily & { key: ToolFamilyKey | null })[];
}

/** Families by group, each group in Hermes's order; empty groups are left out. */
export function groupToolFamilies(families: readonly ToolFamily[]): ToolGroupView[] {
  const byGroup = new Map<ToolGroup, ToolGroupView["families"]>();
  for (const family of families) {
    const key = toolFamilyKey(family.name);
    const group: ToolGroup = key ? FAMILIES[key] : "outside";
    byGroup.set(group, [...(byGroup.get(group) ?? []), { ...family, key }]);
  }
  return TOOL_GROUPS.flatMap((group) => {
    const list = byGroup.get(group);
    return list ? [{ group, families: list }] : [];
  });
}

/** Hermes's English title for a family without words of its own, or its key made readable. */
export function fallbackToolTitle(family: Pick<ToolFamily, "label" | "name">): string {
  return family.label.trim() || readableName(family.name);
}

/** The first line of Hermes's description, for a family without words of its own. */
export function fallbackToolDescription(family: Pick<ToolFamily, "description">): string {
  return family.description.split("\n")[0]?.trim() ?? "";
}

/**
 * "claude-code" reads "Claude code"; a duplicate's path reads as its last part. The capital follows
 * no language: these are technical names, and Turkish would write "invoices" as "İnvoices".
 */
export function readableName(name: string): string {
  const last = name.split("/").filter(Boolean).at(-1) ?? name;
  const words = last.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : name;
}

/**
 * The sections know-how is listed in: what the Bot learned, the company's know-how every Bot
 * reads, what was installed, what came with Hermes.
 */
export const SKILL_SECTIONS = ["learned", "company", "installed", "builtIn"] as const;
export type SkillSection = (typeof SKILL_SECTIONS)[number];

const SECTION_OF: Record<SkillOrigin, SkillSection> = {
  learned: "learned",
  taught: "learned",
  made: "learned",
  installed: "installed",
  company: "company",
  builtIn: "builtIn",
};

/** Lower-cased in the reader's language, so Turkish İ and I match the way a reader expects. */
const fold = (text: string, locale: string) => text.toLocaleLowerCase(locale);

/** Whether a skill matches a search: its title, technical name, category or description. */
export function skillMatches(skill: Skill, query: string, locale: string): boolean {
  const words = fold(query, locale).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = fold(
    [readableName(skill.name), skill.name, skill.category ?? "", skill.description].join(" "),
    locale,
  );
  return words.every((word) => haystack.includes(word));
}

export interface SkillSectionView {
  section: SkillSection;
  skills: Skill[];
}

/** Skills by section, matching `query`, each section sorted by title; empty sections are left out. */
export function groupSkills(
  skills: readonly Skill[],
  query: string,
  locale: string,
): SkillSectionView[] {
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  return SKILL_SECTIONS.flatMap((section) => {
    const list = skills
      .filter((skill) => SECTION_OF[skill.origin] === section && skillMatches(skill, query, locale))
      .sort((a, b) => collator.compare(readableName(a.name), readableName(b.name)));
    return list.length ? [{ section, skills: list }] : [];
  });
}

/** A service a person can pick on a family's setup: not one that signs in elsewhere. */
export type PickableService = ToolService & {
  state: Exclude<ToolService["state"], "elsewhere">;
};

export interface ServiceChoices {
  /** The services a person can pick here, in Hermes's order. */
  choices: PickableService[];
  /** Those that need a sign-in Novogent does not make, named so nothing is hidden. */
  elsewhere: ToolService[];
  /** The one picked first: the one in use when it can be picked, else the first ready, else the first. */
  first: string | null;
}

/** How a family's setup offers its services. */
export function serviceChoices(setup: Pick<ToolSetup, "services">): ServiceChoices {
  const choices = setup.services.filter(
    (service): service is PickableService => service.state !== "elsewhere",
  );
  const first =
    choices.find((service) => service.chosen) ??
    choices.find((service) => service.state === "ready") ??
    choices[0];
  return {
    choices,
    elsewhere: setup.services.filter((service) => service.state === "elsewhere"),
    first: first?.name ?? null,
  };
}

/** Families Hermes offers no service for, whose setup sheet would have nothing in it. */
const NO_SERVICE = new Set(["terminal", "code_execution", "file"]);

/** Whether a person can do something about a family that is not ready. */
export function canSetUp(family: Pick<ToolFamily, "name" | "ready">): boolean {
  return !family.ready && !NO_SERVICE.has(family.name);
}

/** How many of the switches are on: tool families or plugins. */
export function countOn(items: readonly { on: boolean }[]): number {
  return items.filter((item) => item.on).length;
}

/** How many pieces of know-how the Bot uses. */
export function countUsed(skills: readonly Pick<Skill, "use">[]): number {
  return skills.filter((skill) => skill.use !== "off").length;
}

/**
 * The name new know-how is kept under, for the one a person typed: "Fiyat teklifi yaz" is
 * "fiyat-teklifi-yaz". Empty while the name has no letter or digit Hermes takes.
 */
export const skillNameFor = (name: string): string => plainName(name, SKILL_NEW_NAME_MAX);

export interface SkillDocument {
  /** The document's text after its front matter. */
  body: string;
  /** The front matter's plain facts a details line shows, when the skill states them. */
  facts: { version?: string; author?: string; license?: string };
}

const FACT_KEYS = ["version", "author", "license"] as const;

/**
 * Splits a SKILL.md into its text and a few facts of its YAML front matter. Only top-level
 * one-line scalars are read; nested blocks and lists are skipped, since a details line needs no
 * more and the text is shown as written.
 */
export function splitSkillDocument(content: string): SkillDocument {
  const { front, body } = splitFrontMatter(content);
  const facts: SkillDocument["facts"] = {};
  for (const line of (front?.yaml ?? "").split(/\r?\n/)) {
    const pair = /^([A-Za-z_][\w-]*):[ \t]*(.*)$/.exec(line);
    if (!pair) continue;
    const key = FACT_KEYS.find((fact) => fact === pair[1]);
    const value = unquoteYaml(pair[2] ?? "");
    if (key && value && !/^[[{|>]/.test(value)) facts[key] = value;
  }
  return { body: body.trim(), facts };
}
