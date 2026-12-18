import { fork } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { ROOT_DIR } from "./paths";
import type { ColumnRecord, ForeignKeyRecord, IndexRecord } from "./types";

export interface RuntimeTable {
  symbol: string;
  name: string;
  columns: ColumnRecord[];
  indexes: IndexRecord[];
  foreignKeys: ForeignKeyRecord[];
}

interface DrizzleColumn {
  name: string;
  notNull: boolean;
  primary: boolean;
  hasDefault: boolean;
  default?: unknown;
  defaultFn?: unknown;
  onUpdateFn?: unknown;
  enumValues?: string[];
  columnType?: string;
  mode?: string;
  isUnique?: boolean;
  uniqueName?: string;
  getSQLType(): string;
}

interface DrizzleIndex {
  config: {
    name?: string;
    unique?: boolean;
    columns: { name?: string }[];
    where?: unknown;
  };
}

interface DrizzleForeignKey {
  onDelete?: string;
  onUpdate?: string;
  getName?: () => string | undefined;
  reference: () => {
    columns: { name: string }[];
    foreignTable: unknown;
    foreignColumns: { name: string }[];
  };
}

interface DrizzleUniqueConstraint {
  name?: string;
  columns: { name?: string }[];
  getName?: () => string | undefined;
}

interface DrizzleTableConfig {
  name: string;
  columns: DrizzleColumn[];
  indexes: DrizzleIndex[];
  foreignKeys: DrizzleForeignKey[];
  uniqueConstraints?: DrizzleUniqueConstraint[];
}

interface SqliteCore {
  getTableConfig: (table: unknown) => DrizzleTableConfig;
  SQLiteTable: unknown;
  uniqueKeyName?: (table: unknown, columns: string[]) => string;
}

const clip = (text: string): string => (text.length > 64 ? `${text.slice(0, 61)}…` : text);

/** A `sql` default is rendered from its string chunks, which is the SQL Drizzle emits. */
const sqlText = (value: { queryChunks?: unknown[] }): string => {
  const parts = (value.queryChunks ?? []).map((chunk) => {
    const strings = (chunk as { value?: unknown }).value;
    if (typeof strings === "string") return strings;
    return Array.isArray(strings) && strings.every((part) => typeof part === "string")
      ? strings.join("")
      : "?";
  });
  return `sql ${parts.join("").trim()}`;
};

const describeDefault = (column: DrizzleColumn): string | undefined => {
  if (column.default !== undefined) {
    const value = column.default;
    if (value && typeof value === "object" && "queryChunks" in value)
      return clip(sqlText(value as { queryChunks?: unknown[] }));
    const text =
      typeof value === "string"
        ? `'${value}'`
        : typeof value === "object"
          ? JSON.stringify(value)
          : String(value);
    return clip(text);
  }
  if (column.defaultFn) return "fn()";
  return undefined;
};

/** Column classes whose mode is fixed by the class rather than stored on the column. */
const CLASS_MODES: Record<string, string> = {
  SQLiteTextJson: "json",
  SQLiteBlobJson: "json",
  SQLiteBlobBuffer: "buffer",
  SQLiteBigInt: "bigint",
  SQLiteBoolean: "boolean",
};

const modeOf = (column: DrizzleColumn): string | undefined =>
  column.mode ?? CLASS_MODES[column.columnType ?? ""];

const SECRET_NAME = /(^|_)(password|secret|token|access_token|refresh_token|id_token|api_key)$/;

/** Semantic role of a column, read from its name and storage. */
export const columnRole = (column: ColumnRecord): string | undefined => {
  const { name, mode, primary } = column;
  if (primary) return "id";
  if (name === "deleted_at") return "soft-delete";
  if (name === "created_at" || name === "updated_at") return "timestamp";
  if (SECRET_NAME.test(name)) return "secret";
  if (name.endsWith("_id")) return "reference";
  if (mode === "json") return "json";
  return undefined;
};

/** One schema barrel to import: the owning unit's directory and the repository-relative entry. */
export interface SchemaRequest {
  dir: string;
  entry: string;
}

export type SchemaResult = { tables: RuntimeTable[] } | { error: string };

let importedInProcess = false;

/**
 * Import schema barrels and read every Drizzle SQLite table each exports, one
 * result per entry.
 *
 * ESM caches a module and its whole import graph for the life of the process,
 * so only the process's first load imports in-process; every later load (an
 * MCP server refreshing after an edit) runs in one fresh child process.
 */
export const loadRuntimeTables = async (
  requests: SchemaRequest[],
): Promise<Map<string, SchemaResult>> => {
  if (!requests.length) return new Map();
  if (importedInProcess) return loadInChild(requests);
  importedInProcess = true;
  return loadInProcess(requests);
};

const WORKER = join(dirname(fileURLToPath(import.meta.url)), "schema-worker.ts");
const PACKAGE_DIR = join(dirname(fileURLToPath(import.meta.url)), "../..");

const describeError = (error: unknown): string =>
  String(error instanceof Error ? error.message : error).slice(0, 300);

/** A worker that fails to answer leaves every entry with that error, so the build falls back to declarations. */
const loadInChild = (requests: SchemaRequest[]): Promise<Map<string, SchemaResult>> =>
  new Promise((resolve) => {
    let settled = false;
    const settle = (results: Map<string, SchemaResult>) => {
      if (settled) return;
      settled = true;
      child.kill();
      resolve(results);
    };
    const fail = (error: unknown) =>
      settle(new Map(requests.map(({ entry }) => [entry, { error: describeError(error) }])));
    // stdout stays closed: the MCP server's stdout carries its JSON-RPC framing.
    const child = fork(WORKER, [JSON.stringify(requests)], {
      cwd: PACKAGE_DIR,
      execArgv: ["--import", "tsx"],
      env: { ...process.env, NOVOGENT_CTX_ROOT: ROOT_DIR },
      stdio: ["ignore", "ignore", "inherit", "ipc"],
    });
    child.once("message", (results) => settle(new Map(results as [string, SchemaResult][])));
    child.once("error", fail);
    child.once("exit", (code, signal) =>
      fail(`schema worker exited (${signal ?? code}) before answering`),
    );
  });

export const loadInProcess = async (
  requests: SchemaRequest[],
): Promise<Map<string, SchemaResult>> => {
  const results = new Map<string, SchemaResult>();
  for (const { dir, entry } of requests) {
    try {
      results.set(entry, { tables: await loadEntry(dir, entry) });
    } catch (error) {
      results.set(entry, { error: describeError(error) });
    }
  }
  return results;
};

/**
 * Drizzle is resolved from the owning package so `is(value, SQLiteTable)`
 * sees the same class instance the schema module constructed; a copy resolved
 * from elsewhere would fail the identity check even at the same version.
 */
const loadEntry = async (dir: string, entry: string): Promise<RuntimeTable[]> => {
  const require = createRequire(join(ROOT_DIR, dir, "package.json"));
  const sqliteCore = (await import(
    pathToFileURL(require.resolve("drizzle-orm/sqlite-core")).href
  )) as SqliteCore;
  const core = (await import(pathToFileURL(require.resolve("drizzle-orm")).href)) as {
    is: (value: unknown, type: unknown) => boolean;
  };
  const module = (await import(pathToFileURL(join(ROOT_DIR, entry)).href)) as Record<
    string,
    unknown
  >;
  const tables: RuntimeTable[] = [];
  for (const [symbol, value] of Object.entries(module)) {
    if (!core.is(value, sqliteCore.SQLiteTable)) continue;
    const config = sqliteCore.getTableConfig(value);
    const propByColumn = new Map<unknown, string>();
    for (const [prop, candidate] of Object.entries(value as Record<string, unknown>)) {
      if (candidate && typeof candidate === "object" && "columnType" in candidate) {
        propByColumn.set(candidate, prop);
      }
    }
    const columns = config.columns.map((column): ColumnRecord => {
      const record: ColumnRecord = {
        name: column.name,
        prop: propByColumn.get(column) ?? column.name,
        type: column.getSQLType(),
        ...(modeOf(column) ? { mode: modeOf(column) } : {}),
        notNull: column.notNull,
        primary: column.primary,
        hasDefault: column.hasDefault,
        default: describeDefault(column),
        ...(column.onUpdateFn ? { onUpdate: true } : {}),
        enumValues: column.enumValues?.length ? column.enumValues : undefined,
      };
      record.role = columnRole(record);
      return record;
    });
    const indexes = config.indexes.map((index): IndexRecord => ({
      name: index.config.name ?? "(unnamed)",
      unique: index.config.unique === true,
      columns: index.config.columns.map((column) => column.name ?? "(expr)"),
      partial: Boolean(index.config.where),
    }));
    const uniques = (config.uniqueConstraints ?? []).map((constraint): IndexRecord => ({
      name: constraint.name ?? constraint.getName?.() ?? "(unnamed)",
      unique: true,
      columns: constraint.columns.map((column) => column.name ?? "(expr)"),
      partial: false,
    }));
    // A column's own `.unique()` is a constraint that getTableConfig leaves on the column.
    const columnUniques = config.columns
      .filter((column) => column.isUnique)
      .map((column): IndexRecord => ({
        name: column.uniqueName ?? sqliteCore.uniqueKeyName?.(value, [column.name]) ?? "(unnamed)",
        unique: true,
        columns: [column.name],
        partial: false,
      }));
    const foreignKeys = config.foreignKeys.map((key): ForeignKeyRecord => {
      const reference = key.reference();
      return {
        name: key.getName?.() ?? "(unnamed)",
        columns: reference.columns.map((column) => column.name),
        table: sqliteCore.getTableConfig(reference.foreignTable).name,
        foreignColumns: reference.foreignColumns.map((column) => column.name),
        ...(key.onDelete ? { onDelete: key.onDelete } : {}),
        ...(key.onUpdate ? { onUpdate: key.onUpdate } : {}),
      };
    });
    tables.push({
      symbol,
      name: config.name,
      columns,
      indexes: [...indexes, ...uniques, ...columnUniques],
      foreignKeys,
    });
  }
  return tables;
};
