import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";

import { MEMORY_DIR, ROOT_DIR, globToRegExp, matchesGlob, repoFileExists } from "../index/paths";

export const MEMORY_TYPES = ["decision", "trap", "env", "feedback", "rejected"] as const;
/** Types whose fact lives in the checkout, so an entry must link the files that ground it. */
const LINKED_TYPES: readonly MemoryType[] = ["decision", "env"];

/**
 * Days after `verified` before `ctx check` asks for a review. Memory is an
 * inbox: an entry older than this is verified again, moved to its owner, or
 * removed.
 */
export const REVIEW_AFTER_DAYS = 30;

export type MemoryType = (typeof MEMORY_TYPES)[number];

export interface MemoryEntry {
  id: string;
  type: MemoryType;
  scope: string[];
  created: string;
  verified: string;
  links: string[];
  tags: string[];
  title: string;
  body: string;
  file: string;
}

export interface MemoryIssue {
  file: string;
  message: string;
}

const MAX_BODY_LINES = 14;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const today = (): string => new Date().toISOString().slice(0, 10);

const asStringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

/** Parse one memory file. Returns issues instead of throwing so `check` can report every file. */
export const parseMemory = (
  file: string,
  content: string,
): { entry?: MemoryEntry; issues: MemoryIssue[] } => {
  const issues: MemoryIssue[] = [];
  const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return { issues: [{ file, message: "missing YAML frontmatter" }] };
  let meta: Record<string, unknown>;
  try {
    meta = (parseYaml(match[1] ?? "") ?? {}) as Record<string, unknown>;
  } catch (error) {
    return {
      issues: [{ file, message: `invalid frontmatter: ${String(error)}` }],
    };
  }
  const body = (match[2] ?? "").trim();
  const id = typeof meta.id === "string" ? meta.id : "";
  const expectedId = file.slice(file.lastIndexOf("/") + 1).replace(/\.md$/, "");
  if (!SLUG.test(id)) issues.push({ file, message: "id must be a kebab-case slug" });
  if (id !== expectedId)
    issues.push({
      file,
      message: `id "${id}" must equal the filename "${expectedId}"`,
    });
  const type = meta.type as MemoryType;
  if (!MEMORY_TYPES.includes(type))
    issues.push({
      file,
      message: `type must be one of ${MEMORY_TYPES.join(", ")}`,
    });
  if ("status" in meta)
    issues.push({
      file,
      message:
        "status is not part of the contract; an entry that no longer holds is removed with ctx retire or ctx promote",
    });
  const scope = asStringList(meta.scope);
  if (!scope.length)
    issues.push({
      file,
      message: "scope needs at least one path glob or package name",
    });
  const created = typeof meta.created === "string" ? meta.created : "";
  const verified = typeof meta.verified === "string" ? meta.verified : created;
  if (!DATE.test(created)) issues.push({ file, message: "created must be YYYY-MM-DD" });
  if (!DATE.test(verified)) issues.push({ file, message: "verified must be YYYY-MM-DD" });
  const links = asStringList(meta.links);
  if (LINKED_TYPES.includes(type) && !links.length)
    issues.push({
      file,
      message: `a ${type} entry needs links to the files that ground it, so ctx check --stale can watch them`,
    });
  for (const link of links) {
    if (/^https?:\/\//.test(link)) continue;
    if (!repoFileExists(link)) issues.push({ file, message: `link does not exist: ${link}` });
  }
  const title = body.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? "";
  if (!title) issues.push({ file, message: "body must start with a `# Title` line" });
  const bodyLines = body.split("\n").filter((line) => line.trim() && !line.startsWith("# "));
  if (bodyLines.length > MAX_BODY_LINES) {
    issues.push({
      file,
      message: `body has ${bodyLines.length} lines; keep it within ${MAX_BODY_LINES}`,
    });
  }
  for (const required of ["**Why:**", "**Apply:**"]) {
    if (!body.includes(required))
      issues.push({ file, message: `body must contain a ${required} line` });
  }
  const entry: MemoryEntry = {
    id,
    type,
    scope,
    created,
    verified,
    links,
    tags: asStringList(meta.tags),
    title,
    body,
    file,
  };
  return { entry, issues };
};

export const readMemories = (): {
  entries: MemoryEntry[];
  issues: MemoryIssue[];
} => {
  if (!existsSync(MEMORY_DIR)) return { entries: [], issues: [] };
  const entries: MemoryEntry[] = [];
  const issues: MemoryIssue[] = [];
  for (const name of readdirSync(MEMORY_DIR).sort()) {
    if (!name.endsWith(".md") || name === "README.md") continue;
    const file = `docs/memory/${name}`;
    const parsed = parseMemory(file, readFileSync(join(MEMORY_DIR, name), "utf8"));
    issues.push(...parsed.issues);
    if (parsed.entry) entries.push(parsed.entry);
  }
  return { entries, issues };
};

/**
 * Whether a scope covers a query path. A file inside the scope matches, and so
 * does a directory that contains the scope or that the scope's glob reaches
 * into, so `ctx recall packages/db` finds entries scoped to `packages/db/**`.
 * Path prefixes compare whole segments: `packages/db` does not cover
 * `packages/db-utils`.
 */
export const scopeCovers = (scope: string, query: string): boolean => {
  if (matchesGlob(query, scope)) return true;
  if (!scope.includes("*"))
    return query === scope || query.startsWith(`${scope}/`) || scope.startsWith(`${query}/`);
  const globSegments = scope.split("/");
  const querySegments = query.split("/");
  for (const [position, segment] of querySegments.entries()) {
    const glob = globSegments[position];
    if (glob === undefined) return false;
    if (glob === "**") return true;
    if (!globToRegExp(glob).test(segment)) return false;
  }
  return true;
};

/**
 * Entries whose scope covers the path or names the topic (id, tags, title
 * words, package). `packageDir` maps a `@novogent/…` name to its directory so
 * package-name scopes and queries compare as paths.
 */
export const recallMemories = (
  entries: MemoryEntry[],
  rawQuery: string,
  packageDir: (name: string) => string | undefined = () => undefined,
): MemoryEntry[] => {
  const trimmed = rawQuery.trim().replace(/^\.\//, "").replace(/\/+$/, "");
  const query = packageDir(trimmed) ?? trimmed;
  const lowered = rawQuery.toLowerCase();
  const words = lowered.split(/[\s,]+/).filter(Boolean);
  // Specificity is the literal (non-wildcard) length of the best matching scope, so an entry
  // scoped to one package outranks one scoped to `packages/**` for the same path.
  const specificity = (entry: MemoryEntry): number => {
    let best = -1;
    for (const declared of entry.scope) {
      const dir = packageDir(declared);
      const scope = dir ? `${dir}/**` : declared;
      if (scopeCovers(scope, query)) best = Math.max(best, scope.replace(/\*/g, "").length);
    }
    if (best >= 0) return best;
    const haystack =
      `${entry.id} ${entry.title} ${entry.tags.join(" ")} ${entry.scope.join(" ")}`.toLowerCase();
    return words.length > 0 && words.every((word) => haystack.includes(word)) ? 0 : -1;
  };
  return entries
    .map((entry) => ({ entry, score: specificity(entry) }))
    .filter(({ score }) => score >= 0)
    .sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id))
    .map(({ entry }) => entry);
};

export interface NewMemory {
  id: string;
  type: MemoryType;
  scope: string[];
  title: string;
  fact: string;
  why: string;
  apply: string;
  links?: string[];
  tags?: string[];
}

/** Writing an entry restates its fact, so `verified` is today even when `created` keeps an older date. */
export const renderMemory = (input: NewMemory, created = today()): string => {
  const meta = {
    id: input.id,
    type: input.type,
    scope: input.scope,
    created,
    verified: today(),
    links: input.links ?? [],
    tags: input.tags ?? [],
  };
  return `---\n${stringifyYaml(meta).trimEnd()}\n---\n\n# ${input.title}\n\n${input.fact.trim()}\n\n**Why:** ${input.why.trim()}\n\n**Apply:** ${input.apply.trim()}\n`;
};

/** Write a new entry. Refuses an existing id and near-duplicate slugs so knowledge stays single-owned. */
export const writeMemory = (input: NewMemory): { file: string; issues: MemoryIssue[] } => {
  const file = `docs/memory/${input.id}.md`;
  const content = renderMemory(input);
  const parsed = parseMemory(file, content);
  if (parsed.issues.length) return { file, issues: parsed.issues };
  const existing = readMemories().entries;
  if (existing.some((entry) => entry.id === input.id)) {
    return {
      file,
      issues: [
        {
          file,
          message: "id already exists; edit that entry or choose another id",
        },
      ],
    };
  }
  const tokens = new Set(input.id.split("-"));
  const similar = existing.find((entry) => {
    const other = entry.id.split("-");
    const overlap = other.filter((token) => tokens.has(token)).length;
    return overlap >= 3 && overlap / Math.max(other.length, tokens.size) >= 0.75;
  });
  if (similar) {
    return {
      file,
      issues: [
        {
          file,
          message: `near-duplicate of ${similar.id}; extend it or pass --force`,
        },
      ],
    };
  }
  mkdirSync(MEMORY_DIR, { recursive: true });
  writeFileSync(join(ROOT_DIR, file), content);
  return { file, issues: [] };
};

export const writeMemoryForced = (input: NewMemory): { file: string; issues: MemoryIssue[] } => {
  const file = `docs/memory/${input.id}.md`;
  const previous = readMemories().entries.find((entry) => entry.id === input.id);
  const content = renderMemory(input, previous?.created);
  const parsed = parseMemory(file, content);
  if (parsed.issues.length) return { file, issues: parsed.issues };
  mkdirSync(MEMORY_DIR, { recursive: true });
  writeFileSync(join(ROOT_DIR, file), content);
  return { file, issues: [] };
};

const setField = (content: string, key: string, value: string): string =>
  content.replace(new RegExp(`^${key}:.*$`, "m"), `${key}: ${value}`);

const memoryPath = (id: string): string => `docs/memory/${id}.md`;

const requireEntry = (id: string): string => {
  if (!SLUG.test(id) || !existsSync(join(ROOT_DIR, memoryPath(id))))
    throw new Error(`no memory entry with id "${id}"`);
  return memoryPath(id);
};

/** Stamp today's date on an entry a session confirmed against the checkout. */
export const verifyMemory = (id: string): string => {
  const file = requireEntry(id);
  const absolute = join(ROOT_DIR, file);
  writeFileSync(absolute, setField(readFileSync(absolute, "utf8"), "verified", today()));
  return file;
};

/** Whether an entry's last verification is older than the review window. */
export const reviewDue = (entry: MemoryEntry, now = today()): number | undefined => {
  const age = Math.floor((Date.parse(now) - Date.parse(entry.verified)) / 86_400_000);
  return age > REVIEW_AFTER_DAYS ? age : undefined;
};

/** Tracked or untracked files, outside the entry itself, that name the entry's file. */
const referencesTo = (id: string): string[] => {
  try {
    return execFileSync("git", ["grep", "-l", "--untracked", "-F", `${id}.md`], {
      cwd: ROOT_DIR,
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString("utf8")
      .split("\n")
      .filter((path) => path && path !== memoryPath(id));
  } catch {
    return [];
  }
};

export interface RemovalInput {
  id: string;
  /** Owners the fact moved to; empty for a retirement. */
  to: string[];
  references: string[];
  pathExists: (path: string) => boolean;
}

/** Reasons a removal must not happen; empty when the entry can be deleted. */
export const removalIssues = (input: RemovalInput): string[] => {
  const issues: string[] = [];
  for (const target of input.to) {
    if (target.startsWith("docs/memory/"))
      issues.push(
        `${target} is a memory entry; promote to the owning reference, decision, code or contract`,
      );
    else if (!input.pathExists(target)) issues.push(`promotion target does not exist: ${target}`);
  }
  for (const reference of input.references)
    issues.push(
      `${reference} links ${memoryPath(input.id)}; carry the fact into it and drop the link first`,
    );
  return issues;
};

/**
 * Delete an entry whose fact moved to an owner (`to` set) or no longer holds.
 * Git history keeps the text; the repository keeps no retired entries.
 */
export const removeMemory = (id: string, to: string[] = []): { file: string; issues: string[] } => {
  const file = requireEntry(id);
  const issues = removalIssues({
    id,
    to,
    references: referencesTo(id),
    pathExists: repoFileExists,
  });
  if (!issues.length) rmSync(join(ROOT_DIR, file));
  return { file, issues };
};

/** Latest commit date of a repository path, or undefined for URLs and untracked paths. */
export const pathLastChanged = (path: string): string | undefined => {
  if (/^https?:\/\//.test(path)) return undefined;
  try {
    const output = execFileSync("git", ["log", "-1", "--format=%cs", "--", path], {
      cwd: ROOT_DIR,
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString("utf8")
      .trim();
    return output || undefined;
  } catch {
    return undefined;
  }
};
