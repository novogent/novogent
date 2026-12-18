import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";

import { PATTERNS_FILE, ROOT_DIR, readRepoFile, repoFileExists } from "./paths";
import type { AdrRecord, PatternRecord, SkillRecord } from "./types";

const ADR_CATALOG = ".agents/README.md";
const SKILLS_DIR = ".agents/skills";

const frontmatter = (content: string): Record<string, string> => {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  const fields: Record<string, string> = {};
  if (!match) return fields;
  for (const line of (match[1] ?? "").split("\n")) {
    const pair = line.match(/^([A-Za-z_-]+):\s*(.*)$/);
    if (pair) fields[pair[1] ?? ""] = (pair[2] ?? "").replace(/^"|"$/g, "");
  }
  return fields;
};

/** Every skill directory with a SKILL.md, with the decision records its file links. */
export const readSkills = (): SkillRecord[] => {
  const root = join(ROOT_DIR, SKILLS_DIR);
  if (!existsSync(root)) return [];
  const skills: SkillRecord[] = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
    const file = join(root, entry.name, "SKILL.md");
    if (!existsSync(file)) continue;
    const content = readFileSync(file, "utf8");
    const fields = frontmatter(content);
    const decisions = [...content.matchAll(/decisions\/(\d{3})-/g)].map(
      (match) => `ADR-${match[1]}`,
    );
    skills.push({
      name: fields.name ?? entry.name,
      description: fields.description ?? "",
      file: `${SKILLS_DIR}/${entry.name}/SKILL.md`,
      decisions: [...new Set(decisions)].sort(),
    });
  }
  return skills.sort((a, b) => a.name.localeCompare(b.name));
};

const stripLink = (cell: string): { text: string; target?: string } => {
  const link = cell.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
  return link ? { text: link[1] ?? "", target: link[2] } : { text: cell };
};

/** Rows of the decision catalog table; the catalog may be empty or absent while records are being written. */
const catalogRows = (): AdrRecord[] => {
  if (!repoFileExists(ADR_CATALOG)) return [];
  const content = readRepoFile(ADR_CATALOG);
  const rows: AdrRecord[] = [];
  for (const line of content.split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line
      .slice(1, line.trimEnd().endsWith("|") ? line.trimEnd().length - 1 : undefined)
      .split("|")
      .map((cell) => cell.trim());
    if (cells.length < 4) continue;
    const id = stripLink(cells[0] ?? "");
    if (!/^ADR-\d{3}$/.test(id.text)) continue;
    const owner = stripLink(cells[3] ?? "");
    rows.push({
      id: id.text,
      title: cells[1] ?? "",
      status: cells[2] ?? "",
      file: id.target ? `.agents/${id.target.replace(/^\.\//, "")}` : "",
      owner: owner.text || undefined,
      skills: [],
    });
  }
  return rows;
};

/** `decisions/NNN-*.md` records of every skill directory, read from their H1 and Status line. */
const decisionFiles = (): AdrRecord[] => {
  const root = join(ROOT_DIR, SKILLS_DIR);
  if (!existsSync(root)) return [];
  const records: AdrRecord[] = [];
  for (const skill of readdirSync(root, { withFileTypes: true })) {
    const dir = join(root, skill.name, "decisions");
    if (!skill.isDirectory() || !existsSync(dir)) continue;
    for (const name of readdirSync(dir).sort()) {
      const number = name.match(/^(\d{3})-[a-z0-9-]+\.md$/)?.[1];
      if (!number) continue;
      const content = readFileSync(join(dir, name), "utf8");
      const heading = content.match(/^#\s+ADR-(\d{3}):\s*(.+)$/m);
      const status = content.match(/^[>\-\s]*\**Status:?\**:?\s*\**\s*([A-Za-z]+)/m)?.[1];
      records.push({
        id: `ADR-${heading?.[1] ?? number}`,
        title: heading?.[2]?.trim() ?? name.replace(/\.md$/, ""),
        status: status ?? "",
        file: `${SKILLS_DIR}/${skill.name}/decisions/${name}`,
        owner: skill.name,
        skills: [],
      });
    }
  }
  return records;
};

/**
 * Decisions from the record files in each skill's `decisions/` directory and
 * from the catalog table in `.agents/README.md`. A record file is the source;
 * a catalog row with no file yet still answers, so either may be empty.
 */
export const readAdrs = (skills: SkillRecord[]): AdrRecord[] => {
  const byId = new Map<string, AdrRecord>();
  for (const row of catalogRows()) byId.set(row.id, row);
  for (const record of decisionFiles()) {
    const row = byId.get(record.id);
    byId.set(record.id, {
      ...record,
      title: record.title || row?.title || "",
      status: record.status || row?.status || "",
    });
  }
  return [...byId.values()]
    .map((adr) => ({
      ...adr,
      skills: [
        ...new Set([
          ...(adr.owner ? [adr.owner] : []),
          ...skills.filter((skill) => skill.decisions.includes(adr.id)).map((skill) => skill.name),
        ]),
      ],
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
};

export interface PatternIssue {
  id: string;
  message: string;
}

/** Curated exemplar pointers. Validation reports structure problems; existence is checked by `ctx check`. */
export const readPatterns = (): {
  patterns: PatternRecord[];
  issues: PatternIssue[];
} => {
  if (!existsSync(PATTERNS_FILE)) return { patterns: [], issues: [] };
  const parsed = parseYaml(readFileSync(PATTERNS_FILE, "utf8")) as unknown;
  const patterns: PatternRecord[] = [];
  const issues: PatternIssue[] = [];
  const list = Array.isArray(parsed) ? parsed : [];
  const seen = new Set<string>();
  for (const [position, raw] of list.entries()) {
    const entry = (raw ?? {}) as Record<string, unknown>;
    const id = typeof entry.id === "string" ? entry.id : `#${position}`;
    const exemplar = (entry.exemplar ?? {}) as Record<string, unknown>;
    if (typeof entry.id !== "string" || !/^[a-z0-9-]+$/.test(entry.id)) {
      issues.push({ id, message: "id must be kebab-case" });
    }
    if (seen.has(id)) issues.push({ id, message: "duplicate id" });
    seen.add(id);
    if (typeof entry.title !== "string") issues.push({ id, message: "title is required" });
    if (typeof exemplar.file !== "string")
      issues.push({ id, message: "exemplar.file is required" });
    const applies = Array.isArray(entry.applies)
      ? entry.applies.filter((v): v is string => typeof v === "string")
      : [];
    if (!applies.length) issues.push({ id, message: "applies needs at least one glob" });
    patterns.push({
      id,
      title: typeof entry.title === "string" ? entry.title : id,
      applies,
      exemplar: {
        file: typeof exemplar.file === "string" ? exemplar.file : "",
        symbol: typeof exemplar.symbol === "string" ? exemplar.symbol : undefined,
      },
      companions: Array.isArray(entry.companions)
        ? entry.companions.filter((v): v is string => typeof v === "string")
        : [],
      decisions: Array.isArray(entry.decisions)
        ? entry.decisions.filter((v): v is string => typeof v === "string")
        : [],
      skill: typeof entry.skill === "string" ? entry.skill : undefined,
      notes: typeof entry.notes === "string" ? entry.notes : undefined,
    });
  }
  return { patterns, issues };
};
