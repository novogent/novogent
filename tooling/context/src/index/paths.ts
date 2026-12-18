import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Repository root, derived from this file's location rather than the cwd.
 * `NOVOGENT_CTX_ROOT` points the index at another tree; the tests use it to
 * build fixture workspaces, and the schema worker inherits it.
 */
export const ROOT_DIR = process.env.NOVOGENT_CTX_ROOT
  ? resolve(process.env.NOVOGENT_CTX_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");

export const CACHE_DIR = join(ROOT_DIR, ".cache/context");
export const MEMORY_DIR = join(ROOT_DIR, "docs/memory");
export const PATTERNS_FILE = join(ROOT_DIR, "tooling/context/patterns.yaml");

export const toPosix = (path: string): string => path.split(sep).join("/");

export const toRepoRelative = (absolute: string): string => toPosix(relative(ROOT_DIR, absolute));

export const fromRepoRelative = (relativePath: string): string => join(ROOT_DIR, relativePath);

export const hashContent = (content: string | Buffer): string =>
  createHash("sha1").update(content).digest("hex");

export interface ListedFile {
  path: string;
  mtimeMs: number;
  size: number;
}

/** Workspace units plus the root `scripts/` directory, whose dev and check scripts no unit owns. */
const SOURCE_ROOTS = ["apps", "packages", "tooling", "scripts"];
export const SOURCE_EXTENSIONS = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const EXCLUDED_SEGMENTS =
  /(^|\/)(node_modules|dist|build|coverage|\.turbo|\.cache|\.expo|\.next|\.output|\.dev)(\/|$)/;

const gitListing = (): string[] | undefined => {
  try {
    return execFileSync(
      "git",
      ["ls-files", "-co", "--exclude-standard", "-z", "--", ...SOURCE_ROOTS],
      {
        cwd: ROOT_DIR,
        maxBuffer: 256 * 1024 * 1024,
        stdio: ["ignore", "pipe", "ignore"],
      },
    )
      .toString("utf8")
      .split("\0")
      .filter(Boolean);
  } catch {
    return undefined;
  }
};

/** Without git, walk the source roots; the excluded segments stand in for the ignore rules. */
const walkListing = (): string[] => {
  const found: string[] = [];
  const walk = (dir: string): void => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const child = join(dir, entry.name);
      const path = toRepoRelative(child);
      if (EXCLUDED_SEGMENTS.test(path)) continue;
      if (entry.isDirectory()) walk(child);
      else if (entry.isFile()) found.push(path);
    }
  };
  for (const root of SOURCE_ROOTS) walk(join(ROOT_DIR, root));
  return found;
};

/**
 * Every tracked or untracked-but-not-ignored source under the source roots.
 * Git owns the ignore rules, so generated trees such as `routeTree.gen.ts`
 * are excluded the same way the rest of the tooling excludes them.
 */
export const listSourceFiles = (): ListedFile[] => {
  const files: ListedFile[] = [];
  for (const entry of gitListing() ?? walkListing()) {
    if (!SOURCE_EXTENSIONS.test(entry)) continue;
    if (/\.d\.[cm]?ts$/.test(entry) || EXCLUDED_SEGMENTS.test(entry)) continue;
    const absolute = join(ROOT_DIR, entry);
    if (!existsSync(absolute)) continue;
    const stat = statSync(absolute);
    if (!stat.isFile()) continue;
    files.push({ path: entry, mtimeMs: stat.mtimeMs, size: stat.size });
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
};

export const readRepoFile = (relativePath: string): string =>
  readFileSync(fromRepoRelative(relativePath), "utf8");

export const repoFileExists = (relativePath: string): boolean =>
  existsSync(fromRepoRelative(relativePath));

/**
 * Minimal glob matcher: `**` crosses directories, `*` and `?` stay within one
 * segment. Enough for scope declarations without adding a dependency.
 */
export const globToRegExp = (glob: string): RegExp => {
  let pattern = "";
  for (let i = 0; i < glob.length; i++) {
    const char = glob[i];
    if (char === "*") {
      if (glob[i + 1] === "*") {
        const followedBySlash = glob[i + 2] === "/";
        pattern += followedBySlash ? "(?:.*/)?" : ".*";
        i += followedBySlash ? 2 : 1;
      } else {
        pattern += "[^/]*";
      }
    } else if (char === "?") {
      pattern += "[^/]";
    } else if (char && /[.+^${}()|[\]\\]/.test(char)) {
      pattern += `\\${char}`;
    } else {
      pattern += char;
    }
  }
  return new RegExp(`^${pattern}$`);
};

export const matchesGlob = (path: string, glob: string): boolean => globToRegExp(glob).test(path);
