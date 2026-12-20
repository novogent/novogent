import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";

import { PATTERNS_FILE, ROOT_DIR, readRepoFile, repoFileExists } from "./paths";
import type { AdrRecord, PatternRecord, ReferenceRecord } from "./types";

const ADR_CATALOG = ".agents/README.md";
const SKILL_DIR = ".agents/skills/novogent";
const ADR_LINK = /decisions\/(\d{3})-/g;

const adrIds = (text: string): string[] => [
  ...new Set([...text.matchAll(ADR_LINK)].map((match) => `ADR-${match[1]}`)),
];

/** Every top-level reference of the Novogent skill, with the decisions it links and those it owns. */
export const readReferences = (): ReferenceRecord[] => {
  const root = join(ROOT_DIR, SKILL_DIR, "references");
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => {
      const content = readFileSync(join(root, entry.name), "utf8");
      return {
        name: entry.name.replace(/\.md$/, ""),
        file: `${SKILL_DIR}/references/${entry.name}`,
        decisions: adrIds(content).sort(),
        owns: adrIds(content.split("\n## Decisions\n")[1] ?? "").sort(),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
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
      references: [],
    });
  }
  return rows;
};

/** The records under the skill's `decisions/`, read from their H1 and Status line. */
const decisionFiles = (): AdrRecord[] => {
  const dir = join(ROOT_DIR, SKILL_DIR, "decisions");
  if (!existsSync(dir)) return [];
  const records: AdrRecord[] = [];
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
      file: `${SKILL_DIR}/decisions/${name}`,
      references: [],
    });
  }
  return records;
};

/**
 * Decisions from the record files in the skill's `decisions/` directory and
 * from the catalog table in `.agents/README.md`. A record file is the source;
 * a catalog row with no file yet still answers, so either may be empty.
 */
export const readAdrs = (references: ReferenceRecord[]): AdrRecord[] => {
  const byId = new Map<string, AdrRecord>();
  for (const row of catalogRows()) byId.set(row.id, row);
  for (const record of decisionFiles()) {
    const row = byId.get(record.id);
    byId.set(record.id, {
      ...record,
      title: record.title || row?.title || "",
      status: record.status || row?.status || "",
      owner: references.find((reference) => reference.owns.includes(record.id))?.name ?? row?.owner,
    });
  }
  return [...byId.values()]
    .map((adr) => ({
      ...adr,
      references: [
        ...new Set([
          ...(adr.owner ? [adr.owner] : []),
          ...references
            .filter((reference) => reference.decisions.includes(adr.id))
            .map((reference) => reference.name),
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
      reference: typeof entry.reference === "string" ? entry.reference : undefined,
      notes: typeof entry.notes === "string" ? entry.notes : undefined,
    });
  }
  return { patterns, issues };
};
