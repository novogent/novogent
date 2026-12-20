import { runCheck, type CheckResult } from "./check";
import type { BuildStats } from "./index/build";
import { discoverUnits } from "./index/discover";
import type { ContextIndex } from "./index/types";
import {
  readMemories,
  recallMemories,
  removeMemory,
  verifyMemory,
  writeMemory,
  writeMemoryForced,
  type MemoryEntry,
  type NewMemory,
} from "./memory/store";
import { findCallTargets, findCallees, findCallers } from "./query/calls";
import {
  formatCallees,
  formatCallers,
  formatConsumers,
  formatImpact,
  formatMemory,
  formatPattern,
  formatProcedure,
  formatSearch,
  formatSymbols,
  formatTable,
  formatTwins,
  formatUnit,
} from "./query/format";
import {
  analyzeImpact,
  readChanges,
  type ChangeSource,
  type FileChange,
  type ImpactOptions,
} from "./query/impact";
import {
  allProcedures,
  findConsumers,
  findProcedures,
  findSymbols,
  findTables,
  findUnit,
  patternsForPath,
  procedureCallSites,
  searchAdrs,
  tableUsage,
  type Consumer,
} from "./query/queries";
import { search, suggestNames, type HitKind, type SearchOptions } from "./query/search";
import { findTwins, type TwinOptions } from "./query/twins";

/**
 * Shared layer behind the `ctx` CLI and the MCP server. `text` is always the
 * human rendering and `data` always the records, so a caller picks the shape
 * instead of the command deciding; `ok` false means "asked for something that
 * is not there", which the CLI turns into a nonzero exit.
 */
export interface CommandResult {
  text: string;
  data: unknown;
  ok: boolean;
}

export interface CommandContext {
  index: ContextIndex;
  stats: BuildStats;
}

const result = (text: string, data: unknown, ok = true): CommandResult => ({ text, data, ok });

/** A miss message with the nearest names of the kinds the command accepts. */
const miss = (
  ctx: CommandContext,
  message: string,
  query: string,
  kinds: readonly HitKind[],
): CommandResult => {
  const near = suggestNames(ctx.index, query, kinds);
  return result(near.length ? `${message}\ndid you mean: ${near.join(", ")}` : message, [], false);
};

/** Changed declarations, their callers, and the packages and tests to check; `changes` defaults to reading `source` from git. */
export const impactCommand = (
  ctx: CommandContext,
  source: ChangeSource,
  options: ImpactOptions = {},
  changes: FileChange[] = readChanges(source),
): CommandResult => {
  const impact = analyzeImpact(ctx.index, changes, options);
  return result(
    formatImpact(source, impact, options.depth ?? 3),
    impact,
    impact.changed.length > 0,
  );
};

export const twinsCommand = (ctx: CommandContext, options: TwinOptions = {}): CommandResult => {
  const groups = findTwins(ctx.index, options);
  return result(formatTwins(groups, options.similarity ?? 0.8), groups);
};

export const findCommand = (
  ctx: CommandContext,
  query: string,
  options: SearchOptions = {},
): CommandResult => {
  const { hits, total } = search(ctx.index, query, options);
  return result(formatSearch(query, hits, total), hits, hits.length > 0);
};

export const tableCommand = (ctx: CommandContext, name: string): CommandResult => {
  const tables = findTables(ctx.index, name);
  const data = tables.map((table) => ({ ...table, usage: tableUsage(ctx.index, table) }));
  if (!tables.length) return miss(ctx, `no table matches "${name}"`, name, ["table"]);
  if (tables.length > 4) {
    const lines = [`${tables.length} tables match; narrow the query:`];
    for (const table of tables)
      lines.push(`  ${table.name}  (${table.symbol}) ${table.unit ?? ""}`);
    return result(lines.join("\n"), data);
  }
  return result(tables.map((table) => formatTable(ctx.index, table)).join("\n\n"), data);
};

export const unitCommand = (ctx: CommandContext, id: string): CommandResult => {
  const unit = findUnit(ctx.index, id);
  if (!unit) return miss(ctx, `no unit matches "${id}"`, id, ["unit"]);
  return result(formatUnit(ctx.index, unit), unit);
};

export const symbolCommand = (ctx: CommandContext, name: string): CommandResult => {
  const definitions = findSymbols(ctx.index, name);
  if (!definitions.length)
    return miss(ctx, formatSymbols(ctx.index, name, definitions), name, ["symbol"]);
  return result(formatSymbols(ctx.index, name, definitions), definitions);
};

export const consumersCommand = (ctx: CommandContext, target: string): CommandResult => {
  const hash = target.lastIndexOf("#");
  const file = hash > 0 ? target.slice(0, hash) : target;
  if (ctx.index.files[file]) {
    const names =
      hash > 0
        ? [target.slice(hash + 1)]
        : (ctx.index.files[file]?.exports ?? [])
            .filter((entry) => entry.kind !== "star")
            .map((entry) => entry.name);
    const byFile = new Map<string, Consumer>();
    for (const name of names)
      for (const consumer of findConsumers(ctx.index, { file, name })) {
        const known = byFile.get(consumer.file);
        byFile.set(
          consumer.file,
          known ? { ...known, typeOnly: known.typeOnly && consumer.typeOnly } : consumer,
        );
      }
    const consumers = [...byFile.values()].sort((a, b) => a.file.localeCompare(b.file));
    return result(`# ${target}\n${formatConsumers(consumers)}`, { file, names, consumers });
  }
  const procedures = findProcedures(ctx.index, target);
  if (procedures.length)
    return result(
      procedures.map((procedure) => formatProcedure(ctx.index, procedure)).join("\n\n"),
      procedures.map((procedure) => ({
        procedure,
        callSites: procedureCallSites(ctx.index, procedure),
      })),
    );
  const tables = findTables(ctx.index, target);
  const single = tables[0];
  if (tables.length === 1 && single)
    return result(formatTable(ctx.index, single), {
      ...single,
      usage: tableUsage(ctx.index, single),
    });
  const definitions = findSymbols(ctx.index, target);
  if (!definitions.length)
    return miss(
      ctx,
      `nothing named "${target}" (symbols are case-sensitive; procedures are dotted client paths such as bots.list)`,
      target,
      ["symbol", "table", "route"],
    );
  const lines: string[] = [];
  const data = definitions.map((definition) => {
    const consumers = findConsumers(ctx.index, { file: definition.file, name: target });
    lines.push(`# ${target}  ${definition.file}:${definition.line}`);
    lines.push(formatConsumers(consumers));
    return { definition, consumers };
  });
  return result(lines.join("\n"), data);
};

/** Shared body of `callers` and `callees`: one section per definition the target names. */
const callsCommand = (
  ctx: CommandContext,
  target: string,
  direction: "callers" | "callees",
): CommandResult => {
  const definitions = findCallTargets(ctx.index, target);
  if (!definitions.length)
    return miss(
      ctx,
      `nothing named "${target}" (case-sensitive; use path#name for one declaration)`,
      target,
      ["symbol"],
    );
  const sections = definitions.map((definition) => {
    const edges =
      direction === "callers"
        ? findCallers(ctx.index, definition)
        : findCallees(ctx.index, definition);
    const format = direction === "callers" ? formatCallers : formatCallees;
    return {
      data: { definition, [direction]: edges },
      text: format(ctx.index, definition, edges),
    };
  });
  return result(
    sections.map((section) => section.text).join("\n\n"),
    sections.map((section) => section.data),
  );
};

export const callersCommand = (ctx: CommandContext, target: string): CommandResult =>
  callsCommand(ctx, target, "callers");

export const calleesCommand = (ctx: CommandContext, target: string): CommandResult =>
  callsCommand(ctx, target, "callees");

export const patternCommand = (ctx: CommandContext, idOrPath?: string): CommandResult => {
  if (!idOrPath) {
    const lines = ctx.index.patterns.map((pattern) => `${pattern.id.padEnd(28)} ${pattern.title}`);
    return result(lines.join("\n") || "no patterns are curated yet", ctx.index.patterns);
  }
  const direct = ctx.index.patterns.find((pattern) => pattern.id === idOrPath);
  if (direct) return result(formatPattern(ctx.index, direct), direct);
  const applicable = patternsForPath(ctx.index, idOrPath);
  if (!applicable.length)
    return result(`no pattern with id "${idOrPath}" and none applies to that path`, [], false);
  const lines = [`patterns applying to ${idOrPath}:`];
  for (const pattern of applicable) lines.push(`  ${pattern.id.padEnd(28)} ${pattern.title}`);
  return result(lines.join("\n"), applicable);
};

export const adrCommand = (ctx: CommandContext, query: string): CommandResult => {
  const adrs = searchAdrs(ctx.index, query);
  if (!adrs.length)
    return result(
      ctx.index.adrs.length
        ? `no decision matches "${query}"`
        : `no decision matches "${query}"; the decision catalog holds no records yet`,
      adrs,
      false,
    );
  const lines = adrs.map(
    (adr) =>
      `${adr.id}  ${adr.status.padEnd(10)} ${adr.title}  ${adr.file || "(no record file)"}${adr.references.length ? `  references: ${adr.references.join(", ")}` : ""}`,
  );
  return result(lines.join("\n"), adrs);
};

export const checkCommand = (
  ctx: CommandContext,
  options: { stale?: boolean } = {},
): CommandResult => {
  const check: CheckResult = runCheck(ctx.index, options);
  const lines: string[] = [];
  for (const warning of check.warnings) lines.push(`warning: ${warning}`);
  for (const error of check.errors) lines.push(`error: ${error}`);
  lines.push(`${check.errors.length} errors, ${check.warnings.length} warnings`);
  return result(lines.join("\n"), check, check.errors.length === 0);
};

export const statsCommand = (ctx: CommandContext): CommandResult => {
  const procedures = allProcedures(ctx.index);
  const data = {
    units: Object.keys(ctx.index.units).length,
    files: ctx.stats.files,
    tables: ctx.index.tables.length,
    procedures: procedures.length,
    mounted: procedures.filter((procedure) => procedure.path).length,
    patterns: ctx.index.patterns.length,
    adrs: ctx.index.adrs.length,
    references: ctx.index.references.length,
    memory: readMemories().entries.length,
  };
  return result(
    `units ${data.units}, files ${data.files}, tables ${data.tables}, procedures ${data.procedures} (${data.mounted} mounted), patterns ${data.patterns}, adrs ${data.adrs}, references ${data.references}, memory ${data.memory}`,
    data,
  );
};

/** `@novogent/…` name to its directory, read from the workspace manifests on first use. */
const workspacePackageDir = (): ((name: string) => string | undefined) => {
  let dirs: Map<string, string> | undefined;
  return (name) => {
    if (!name.startsWith("@")) return undefined;
    dirs ??= new Map(Object.values(discoverUnits()).map((unit) => [unit.name, unit.dir]));
    return dirs.get(name);
  };
};

export const recallCommand = (
  pathOrTopic: string,
  memories: ReturnType<typeof readMemories> = readMemories(),
  packageDir: (name: string) => string | undefined = workspacePackageDir(),
): CommandResult => {
  const { entries, issues } = memories;
  const lines = issues.map((issue) => `warning: ${issue.file}: ${issue.message}`);
  const matched: MemoryEntry[] = recallMemories(entries, pathOrTopic, packageDir);
  if (!matched.length) lines.push(`no memory entries for "${pathOrTopic}"`);
  else lines.push(matched.map(formatMemory).join("\n\n"));
  return result(lines.join("\n"), matched);
};

export const rememberCommand = (
  input: NewMemory,
  options: { force?: boolean } = {},
): CommandResult => {
  const written = options.force ? writeMemoryForced(input) : writeMemory(input);
  if (written.issues.length)
    return result(
      written.issues.map((issue) => `error: ${issue.message}`).join("\n"),
      written,
      false,
    );
  return result(`wrote ${written.file}`, written);
};

export const verifyMemoryCommand = (id: string): CommandResult => {
  const file = verifyMemory(id);
  return result(`verified ${file}`, { id, file });
};

/** Promote (with owners in `to`) or retire an entry; both delete it once nothing links it. */
export const removeMemoryCommand = (id: string, to: string[] = []): CommandResult => {
  const removed = removeMemory(id, to);
  if (removed.issues.length)
    return result(removed.issues.map((issue) => `error: ${issue}`).join("\n"), removed, false);
  return result(
    to.length
      ? `removed ${removed.file}; its fact now lives in ${to.join(", ")}`
      : `removed ${removed.file}`,
    { ...removed, to },
  );
};
