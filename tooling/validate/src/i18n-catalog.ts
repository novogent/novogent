import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import type * as TS from "typescript";

import ts from "./compiler";
import { exportedDeclarations, getLineAndColumn, parseFile } from "./parser";

/**
 * Owner of the user-facing strings ("No literal UI text"). Each language is a directory of group
 * files (`en/chat.ts` exports `chat`) joined by its `index.ts`; English is the reference language.
 */
export const LOCALES_DIR = "packages/i18n/src/locales";
export const REFERENCE_LOCALE = "en";
/** The languages every change writes its texts in; `pnpm i18n` translates the others from them. */
export const REQUIRED_LOCALES = ["en", "tr"] as const;

export const localeDir = (locale: string): string => `${LOCALES_DIR}/${locale}`;

export interface CatalogEntry {
  /** Dotted path, `chat.placeholder`. */
  key: string;
  /** The string value, or null when the value is not a literal string. */
  value: string | null;
  file: string;
  line: number;
}

export interface Catalog {
  /** The group file, or the language directory for a joined catalog. */
  file: string;
  /** Leaf keys. */
  entries: Map<string, CatalogEntry>;
  /** Keys that hold a nested object, `chat`, with where they are written. */
  groups: Map<string, { file: string; line: number }>;
  /** False when a spread, computed key or non-literal object hides keys from a static read. */
  complete: boolean;
  /** Set when a file holds no exported object catalog. */
  error?: string;
}

const unwrap = (node: TS.Expression): TS.Expression => {
  let current = node;
  while (
    ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isParenthesizedExpression(current) ||
    ts.isTypeAssertionExpression(current)
  ) {
    current = current.expression;
  }
  return current;
};

const propertyKey = (name: TS.PropertyName): string | undefined =>
  ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)
    ? name.text
    : undefined;

const emptyCatalog = (file: string): Catalog => ({
  file,
  entries: new Map(),
  groups: new Map(),
  complete: true,
});

/**
 * Read one group file: its first exported `const` whose value is an object literal. The constant's
 * name is the group key, so `export const botState = {...}` holds the `botState.*` keys.
 */
export const parseCatalog = (file: string, sourceFile: TS.SourceFile): Catalog => {
  const catalog = emptyCatalog(file);
  const declaration = exportedDeclarations(sourceFile).find((candidate) => {
    const initializer = candidate.initializer && unwrap(candidate.initializer);
    return initializer !== undefined && ts.isObjectLiteralExpression(initializer);
  });
  const root = declaration?.initializer && unwrap(declaration.initializer);
  if (!declaration || !root || !ts.isObjectLiteralExpression(root)) {
    return { ...catalog, complete: false, error: "no exported object literal catalog" };
  }
  if (!ts.isIdentifier(declaration.name)) {
    return { ...catalog, complete: false, error: "the catalog constant has no plain name" };
  }

  const lineOf = (node: TS.Node) => getLineAndColumn(sourceFile, node.getStart(sourceFile)).line;
  const visit = (object: TS.ObjectLiteralExpression, prefix: string) => {
    for (const property of object.properties) {
      if (!ts.isPropertyAssignment(property)) {
        catalog.complete = false;
        continue;
      }
      const name = propertyKey(property.name);
      if (name === undefined) {
        catalog.complete = false;
        continue;
      }
      const key = `${prefix}.${name}`;
      const value = unwrap(property.initializer);
      if (ts.isObjectLiteralExpression(value)) {
        catalog.groups.set(key, { file, line: lineOf(property) });
        visit(value, key);
      } else if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) {
        catalog.entries.set(key, { key, value: value.text, file, line: lineOf(property) });
      } else {
        catalog.entries.set(key, { key, value: null, file, line: lineOf(property) });
      }
    }
  };
  const group = declaration.name.text;
  catalog.groups.set(group, { file, line: lineOf(declaration) });
  visit(root, group);
  return catalog;
};

/** The names an `index.ts` joins: the shorthand and plain properties of its exported object. */
export const indexGroups = (sourceFile: TS.SourceFile): string[] | null => {
  for (const declaration of exportedDeclarations(sourceFile)) {
    const root = declaration.initializer && unwrap(declaration.initializer);
    if (!root || !ts.isObjectLiteralExpression(root)) continue;
    return root.properties.flatMap((property) =>
      ts.isShorthandPropertyAssignment(property)
        ? [property.name.text]
        : ts.isPropertyAssignment(property)
          ? [propertyKey(property.name) ?? ""]
          : [],
    );
  }
  return null;
};

/**
 * Where catalog files are read from. A staged run reads the git index, so a commit is judged by
 * what it holds rather than by another contributor's unfinished files in the working tree.
 */
export interface CatalogSource {
  kind: "disk" | "index";
  /** File names directly inside a repository-relative directory. */
  list: (dir: string) => string[];
  /** Directory names directly inside a repository-relative directory. */
  dirs: (dir: string) => string[];
  read: (relativePath: string) => string | null;
}

export const diskSource = (repoRoot: string): CatalogSource => ({
  kind: "disk",
  list: (dir) => {
    try {
      return readdirSync(join(repoRoot, dir), { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => entry.name);
    } catch {
      return [];
    }
  },
  dirs: (dir) => {
    try {
      return readdirSync(join(repoRoot, dir), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name);
    } catch {
      return [];
    }
  },
  read: (relativePath) => {
    try {
      return readFileSync(join(repoRoot, relativePath), "utf8");
    } catch {
      return null;
    }
  },
});

export const indexSource = (repoRoot: string): CatalogSource => {
  const git = (args: string[]) =>
    execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const below = (dir: string) =>
    git(["ls-files", "-z", "--cached", "--", dir])
      .split("\0")
      .filter(Boolean)
      .map((path) => path.slice(dir.length + 1));
  return {
    kind: "index",
    list: (dir) => below(dir).filter((rest) => rest.length > 0 && !rest.includes("/")),
    dirs: (dir) => [
      ...new Set(
        below(dir)
          .filter((rest) => rest.includes("/"))
          .map((rest) => rest.split("/")[0] ?? ""),
      ),
    ],
    read: (relativePath) => {
      try {
        return git(["show", `:${relativePath}`]);
      } catch {
        return null;
      }
    },
  };
};

/** The source a check run should read: the index in staged mode, the working tree otherwise. */
export const sourceFor = (repoRoot: string, mode: string): CatalogSource =>
  mode === "staged" ? indexSource(repoRoot) : diskSource(repoRoot);

const fileCache = new Map<string, Catalog | null>();

const readGroupFile = (
  repoRoot: string,
  relativePath: string,
  source: CatalogSource,
): Catalog | null => {
  const key = `${source.kind}:${join(repoRoot, relativePath)}`;
  if (fileCache.has(key)) return fileCache.get(key) ?? null;
  let catalog: Catalog | null = null;
  const text = source.read(relativePath);
  if (text !== null) {
    try {
      catalog = parseCatalog(relativePath, parseFile(join(repoRoot, relativePath), text));
    } catch {
      catalog = null;
    }
  }
  fileCache.set(key, catalog);
  return catalog;
};

/** The group files of a language, sorted; empty when the directory does not exist. */
export const groupFiles = (
  repoRoot: string,
  locale: string,
  source: CatalogSource = diskSource(repoRoot),
): string[] =>
  source
    .list(localeDir(locale))
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".d.ts") && name !== "index.ts")
    .map((name) => `${localeDir(locale)}/${name}`)
    .sort();

/**
 * Join a language's group files into one catalog; null when the language has no files. `current`
 * replaces the on-disk copy of the file the check is reading, so an unsaved edit is what counts.
 */
export const readLocale = (
  repoRoot: string,
  locale: string,
  current?: { file: string; sourceFile: TS.SourceFile },
  source: CatalogSource = diskSource(repoRoot),
): Catalog | null => {
  const files = groupFiles(repoRoot, locale, source);
  if (files.length === 0) return null;
  const joined = emptyCatalog(localeDir(locale));
  for (const file of files) {
    const part =
      current && current.file === file
        ? parseCatalog(file, current.sourceFile)
        : readGroupFile(repoRoot, file, source);
    if (!part || part.error || !part.complete) {
      joined.complete = false;
      joined.error ??= `${file}: ${part?.error ?? "a spread, computed key or non-literal value"}`;
      continue;
    }
    for (const [key, entry] of part.entries) joined.entries.set(key, entry);
    for (const [key, where] of part.groups) joined.groups.set(key, where);
  }
  return joined;
};

/** i18next plural and ordinal suffixes: `count` selects `key_one`, `key_other`, `key_ordinal_two`. */
const PLURAL_SUFFIX = /_(?:ordinal_)?(?:zero|one|two|few|many|other)$/;

export const isPluralKey = (key: string): boolean => PLURAL_SUFFIX.test(key);

export type KeyResolution = "found" | "missing" | "group";

/** Whether `key` names a string i18next can render from the catalog. */
export const resolveKey = (catalog: Catalog, key: string): KeyResolution => {
  if (catalog.entries.has(key)) return "found";
  for (const entry of catalog.entries.keys()) {
    if (
      entry.startsWith(`${key}_`) &&
      PLURAL_SUFFIX.test(entry) &&
      entry.replace(PLURAL_SUFFIX, "") === key
    ) {
      return "found";
    }
  }
  return catalog.groups.has(key) ? "group" : "missing";
};

/** True when some key starts with `prefix`, for a template key such as `botState.${state}`. */
export const hasKeyWithPrefix = (catalog: Catalog, prefix: string): boolean => {
  for (const key of catalog.entries.keys()) if (key.startsWith(prefix)) return true;
  return false;
};

/** `{{name}}` interpolation variables of a value. */
export const interpolations = (value: string): string[] =>
  [...value.matchAll(/\{\{\s*([^}\s,]+)[^}]*\}\}/g)].map((match) => match[1] ?? "").sort();
