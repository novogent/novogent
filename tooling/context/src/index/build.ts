import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { extractFile } from "./ast";
import { readAdrs, readPatterns, readReferences } from "./catalog";
import { discoverUnits, unitForPath } from "./discover";
import { CACHE_DIR, hashContent, listSourceFiles, readRepoFile } from "./paths";
import { resolveSpecifier } from "./resolve";
import { loadRuntimeTables, type RuntimeTable } from "./schema";
import type { ContextIndex, FileRecord, SymbolRef, TableRecord, UnitRecord } from "./types";

const FILES_CACHE = join(CACHE_DIR, "files.json");
const TABLES_CACHE = join(CACHE_DIR, "tables.json");
const CACHE_VERSION = 2;

interface CachedFile {
  hash: string;
  mtimeMs: number;
  size: number;
  record: FileRecord;
}

interface FilesCache {
  version: number;
  entries: Record<string, CachedFile>;
}

export interface TablesCacheEntry {
  inputHash: string;
  tables?: RuntimeTable[];
  error?: string;
  /** A `--skip-schema` placeholder: never a result, so the next full build imports it. */
  skipped?: boolean;
}

interface TablesCache {
  version: number;
  entries: Record<string, TablesCacheEntry>;
}

export interface BuildOptions {
  fresh?: boolean;
  /** Skip runtime schema imports; tables come from cache or the AST fallback. */
  skipSchema?: boolean;
  log?: (message: string) => void;
}

export interface BuildStats {
  files: number;
  parsed: number;
  schemaEntries: number;
  schemaImported: number;
  durationMs: number;
}

const readJson = <T>(file: string, fallback: T): T => {
  if (!existsSync(file)) return fallback;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return fallback;
  }
};

const writeJson = (file: string, value: unknown): void => {
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(file, JSON.stringify(value));
};

/**
 * Incrementally parse every source file, reusing the cached record when the
 * file's size and mtime are unchanged, or when its content hash still matches.
 */
const collectFiles = (
  fresh: boolean,
  units: Record<string, UnitRecord>,
): {
  files: Record<string, FileRecord>;
  parsed: number;
  removed: number;
  cache: FilesCache;
} => {
  const previous = fresh
    ? { version: CACHE_VERSION, entries: {} }
    : readJson<FilesCache>(FILES_CACHE, { version: CACHE_VERSION, entries: {} });
  const usable = previous.version === CACHE_VERSION ? previous.entries : {};
  const entries: Record<string, CachedFile> = {};
  const files: Record<string, FileRecord> = {};
  let parsed = 0;
  for (const listed of listSourceFiles()) {
    const cached = usable[listed.path];
    if (cached && cached.mtimeMs === listed.mtimeMs && cached.size === listed.size) {
      entries[listed.path] = cached;
      files[listed.path] = cached.record;
      continue;
    }
    const content = readRepoFile(listed.path);
    const hash = hashContent(content);
    if (cached && cached.hash === hash) {
      entries[listed.path] = { ...cached, mtimeMs: listed.mtimeMs, size: listed.size };
      files[listed.path] = cached.record;
      continue;
    }
    parsed += 1;
    const record: FileRecord = { ...extractFile(listed.path, content), hash, unit: undefined };
    entries[listed.path] = { hash, mtimeMs: listed.mtimeMs, size: listed.size, record };
    files[listed.path] = record;
  }
  for (const record of Object.values(files)) {
    record.unit = unitForPath(units, record.path)?.name;
  }
  const removed = Object.keys(usable).filter((path) => !entries[path]).length;
  return { files, parsed, removed, cache: { version: CACHE_VERSION, entries } };
};

/**
 * Resolve import targets on every build. Reusing a cached target while it
 * still exists would miss a changed export map or tsconfig `paths`, or a new
 * file that takes precedence, and a full pass is cheap with the memo.
 */
const resolveImports = (
  files: Record<string, FileRecord>,
  units: Record<string, UnitRecord>,
): number => {
  const memo = new Map<string, string | undefined>();
  let changed = 0;
  const resolve = (
    from: string,
    specifier: string,
    cached: string | undefined,
  ): string | undefined => {
    const dir = from.slice(0, from.lastIndexOf("/"));
    // A bare specifier can resolve differently per unit, through that unit's tsconfig `paths`.
    const scope = specifier.startsWith(".") ? dir : (unitForPath(units, from)?.dir ?? "");
    const key = `${scope}\0${specifier}`;
    if (!memo.has(key)) memo.set(key, resolveSpecifier(from, specifier, units));
    const result = memo.get(key);
    if (result !== cached) changed += 1;
    return result;
  };
  for (const record of Object.values(files)) {
    for (const entry of record.imports) {
      entry.resolved = resolve(record.path, entry.specifier, entry.resolved);
    }
    for (const entry of record.exports) {
      if (entry.from) entry.resolvedFrom = resolve(record.path, entry.from, entry.resolvedFrom);
    }
  }
  return changed;
};

/** The module and exported name a local identifier is imported as, if it is an import. */
const importedBinding = (
  record: FileRecord,
  local: string,
): { resolved?: string; name: string } | undefined => {
  for (const entry of record.imports) {
    if (entry.default === local) return { resolved: entry.resolved, name: "default" };
    if (entry.namespace === local) return { resolved: entry.resolved, name: "*" };
    const named = entry.names.find((candidate) => candidate.local === local);
    if (named) return { resolved: entry.resolved, name: named.imported };
  }
  return undefined;
};

/** Follow re-exports to the file that declares `name`. `*` names mark namespace re-exports. */
export const createExportResolver = (files: Record<string, FileRecord>) => {
  const memo = new Map<string, SymbolRef | undefined>();
  const resolve = (file: string, name: string, depth = 0): SymbolRef | undefined => {
    const key = `${file}\0${name}`;
    if (memo.has(key)) return memo.get(key);
    memo.set(key, undefined);
    const record = files[file];
    let result: SymbolRef | undefined;
    if (record && depth < 12) {
      const direct = record.exports.find((entry) => entry.name === name && entry.kind !== "star");
      if (direct) {
        if (direct.kind !== "reexport") {
          result = { file, name };
        } else if (direct.from) {
          result = direct.resolvedFrom
            ? direct.source === "*"
              ? { file: direct.resolvedFrom, name: "*" }
              : resolve(direct.resolvedFrom, direct.source ?? name, depth + 1)
            : undefined;
        } else {
          // `export { local }` or `export { local as name }`: the local may itself be an import.
          const local = direct.source ?? name;
          const imported = importedBinding(record, local);
          result = imported
            ? !imported.resolved
              ? undefined
              : imported.name === "*"
                ? { file: imported.resolved, name: "*" }
                : resolve(imported.resolved, imported.name, depth + 1)
            : local === name
              ? { file, name }
              : (resolve(file, local, depth + 1) ?? { file, name: local });
        }
      } else {
        for (const star of record.exports) {
          if (star.kind !== "star" || !star.resolvedFrom) continue;
          result = resolve(star.resolvedFrom, name, depth + 1);
          if (result) break;
        }
      }
    }
    memo.set(key, result);
    return result;
  };
  return resolve;
};

/** Definition of a local identifier in a file, through its imports or its own declarations. */
export const createLocalResolver = (
  files: Record<string, FileRecord>,
  resolveExport: ReturnType<typeof createExportResolver>,
) => {
  return (file: string, local: string): SymbolRef | undefined => {
    const record = files[file];
    if (!record) return undefined;
    for (const entry of record.imports) {
      if (!entry.resolved) continue;
      if (entry.default === local) return resolveExport(entry.resolved, "default");
      const named = entry.names.find((name) => name.local === local);
      if (named) return resolveExport(entry.resolved, named.imported);
    }
    if (record.tableDeclarations.some((table) => table.symbol === local))
      return { file, name: local };
    if (record.declarations.some((span) => span.name === local)) return { file, name: local };
    return undefined;
  };
};

const schemaInputHash = (entry: string, files: Record<string, FileRecord>): string => {
  const dir = entry.slice(0, entry.lastIndexOf("/"));
  const hashes = Object.values(files)
    .filter((record) => record.path.startsWith(`${dir}/`))
    .map((record) => `${record.path}:${record.hash}`)
    .sort();
  return hashContent(`${entry}\n${hashes.join("\n")}`);
};

/** Whether a cached schema entry answers for the current inputs without a runtime import. */
export const schemaEntryCurrent = (
  cached: TablesCacheEntry | undefined,
  inputHash: string,
  skipSchema: boolean,
): cached is TablesCacheEntry => cached?.inputHash === inputHash && (!cached.skipped || skipSchema);

const loadTables = async (
  units: Record<string, UnitRecord>,
  files: Record<string, FileRecord>,
  options: BuildOptions,
): Promise<{ tables: TableRecord[]; entries: number; imported: number }> => {
  const cache = readJson<TablesCache>(TABLES_CACHE, { version: CACHE_VERSION, entries: {} });
  const usable = options.fresh || cache.version !== CACHE_VERSION ? {} : cache.entries;
  const next: Record<string, TablesCacheEntry> = {};
  const tables: TableRecord[] = [];
  const slots: {
    unit: UnitRecord;
    entry: string;
    inputHash: string;
    cached: TablesCacheEntry | undefined;
  }[] = [];
  for (const unit of Object.values(units)) {
    const entry = unit.schemaEntry;
    if (!entry) continue;
    const inputHash = schemaInputHash(entry, files);
    let cached = usable[entry];
    if (!schemaEntryCurrent(cached, inputHash, options.skipSchema ?? false)) {
      if (options.skipSchema && cached) {
        // keep stale runtime facts rather than dropping the table entirely
      } else if (options.skipSchema) {
        cached = { inputHash, error: "runtime import skipped", skipped: true };
      } else {
        options.log?.(`schema ${entry}`);
        cached = undefined;
      }
    }
    slots.push({ unit, entry, inputHash, cached });
  }
  const pending = slots.filter((slot) => !slot.cached);
  const loaded = await loadRuntimeTables(
    pending.map(({ unit, entry }) => ({ dir: unit.dir, entry })),
  );
  for (const { unit, entry, inputHash, cached: current } of slots) {
    const cached = current ?? {
      inputHash,
      ...(loaded.get(entry) ?? { error: "schema loader returned no result" }),
    };
    next[entry] = cached;
    if (cached.error) unit.schemaError = cached.error;
    const dir = entry.slice(0, entry.lastIndexOf("/"));
    const declared = Object.values(files)
      .filter((record) => record.path.startsWith(`${dir}/`))
      .flatMap((record) =>
        record.tableDeclarations.map((table) => ({ ...table, file: record.path })),
      );
    if (cached.tables) {
      for (const table of cached.tables) {
        const declaration = declared.find((candidate) => candidate.symbol === table.symbol);
        tables.push({
          name: table.name,
          symbol: table.symbol,
          file: declaration?.file ?? entry,
          line: declaration?.line,
          unit: unit.name,
          columns: table.columns,
          indexes: table.indexes,
          foreignKeys: table.foreignKeys ?? [],
          roles: [],
        });
      }
    } else {
      for (const declaration of declared) {
        tables.push({
          name: declaration.name,
          symbol: declaration.symbol,
          file: declaration.file,
          line: declaration.line,
          unit: unit.name,
          columns: [],
          indexes: [],
          foreignKeys: [],
          roles: [],
          fallback: cached.error ?? "runtime import unavailable",
        });
      }
    }
  }
  writeJson(TABLES_CACHE, { version: CACHE_VERSION, entries: next } satisfies TablesCache);
  return { tables, entries: slots.length, imported: pending.length };
};

const deriveTableRoles = (tables: TableRecord[]): void => {
  for (const table of tables) {
    const roles = new Set<string>();
    if (table.columns.some((column) => column.name === "deleted_at")) roles.add("soft-delete");
    if (table.columns.some((column) => column.role === "secret")) roles.add("holds-secrets");
    if (tables.some((other) => other.foreignKeys.some((key) => key.table === table.name)))
      roles.add("referenced");
    table.roles = [...roles];
  }
};

/** Routers the API serves; every procedure reachable from one gets its dotted client path. */
const ROUTER_ROOTS: SymbolRef[] = [
  { file: "packages/api/src/routers/index.ts", name: "appRouter" },
];

/**
 * Give each reachable procedure its client path (`bots.list`): walk the
 * router objects from the API root, following `key: otherRouter` references
 * through imports. The first path to reach a router wins.
 */
export const attachProcedurePaths = (index: ContextIndex, roots = ROUTER_ROOTS): void => {
  const resolveLocal = createLocalResolver(index.files, createExportResolver(index.files));
  const key = (ref: SymbolRef): string => `${ref.file}#${ref.name}`;
  const reached = new Map<string, string>();
  const queue = roots.map((ref) => ({ ref, prefix: "" }));
  for (let next = queue.shift(); next; next = queue.shift()) {
    const current = key(next.ref);
    if (reached.has(current)) continue;
    reached.set(current, next.prefix);
    const record = index.files[next.ref.file];
    if (!record) continue;
    const alias = record.aliases.find((entry) => entry.name === next.ref.name);
    if (alias && !record.procedures.some((procedure) => procedure.router === next.ref.name)) {
      queue.unshift({
        ref: resolveLocal(record.path, alias.target) ?? { file: record.path, name: alias.target },
        prefix: next.prefix,
      });
    }
    for (const ref of record.routerRefs) {
      if (ref.router !== next.ref.name) continue;
      const target = resolveLocal(record.path, ref.target) ?? {
        file: record.path,
        name: ref.target,
      };
      const prefix = [next.prefix, ref.key].filter(Boolean).join(".");
      queue.push({ ref: target, prefix });
    }
  }
  for (const record of Object.values(index.files)) {
    for (const procedure of record.procedures) {
      const prefix = reached.get(key({ file: record.path, name: procedure.router }));
      if (prefix === undefined) delete procedure.path;
      else procedure.path = [prefix, procedure.key].filter(Boolean).join(".");
    }
  }
};

const resolveWrites = (index: ContextIndex): void => {
  const resolveExport = createExportResolver(index.files);
  const resolveLocal = createLocalResolver(index.files, resolveExport);
  for (const record of Object.values(index.files)) {
    for (const write of record.writes) {
      const namespace = write.member
        ? record.imports.find((entry) => entry.namespace === write.local)
        : undefined;
      write.definition = write.member
        ? namespace?.resolved
          ? resolveExport(namespace.resolved, write.member)
          : undefined
        : resolveLocal(record.path, write.local);
    }
  }
};

/** Build or refresh the index. Query commands call this first so answers reflect the checkout. */
export const buildIndex = async (
  options: BuildOptions = {},
): Promise<{ index: ContextIndex; stats: BuildStats }> => {
  const started = Date.now();
  const phase = (label: string, since: number): number => {
    options.log?.(`${label} ${Date.now() - since} ms`);
    return Date.now();
  };
  let mark = started;
  const units = discoverUnits();
  const { files, parsed, removed, cache } = collectFiles(options.fresh ?? false, units);
  mark = phase("collect", mark);
  const rebound = resolveImports(files, units);
  mark = phase("resolve", mark);
  if (options.fresh || parsed || removed || rebound) {
    writeJson(FILES_CACHE, cache);
    mark = phase("write-cache", mark);
  }
  const { tables, entries, imported } = await loadTables(units, files, options);
  deriveTableRoles(tables);
  mark = phase("tables", mark);
  const references = readReferences();
  const index: ContextIndex = {
    version: 1,
    builtAt: new Date().toISOString(),
    units,
    files,
    tables,
    patterns: readPatterns().patterns,
    adrs: readAdrs(references),
    references,
  };
  attachProcedurePaths(index);
  resolveWrites(index);
  phase("derive", mark);
  return {
    index,
    stats: {
      files: Object.keys(files).length,
      parsed,
      schemaEntries: entries,
      schemaImported: imported,
      durationMs: Date.now() - started,
    },
  };
};
