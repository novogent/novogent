import type {
  ContextIndex,
  PatternRecord,
  ProcedureRecord,
  SymbolRef,
  TableRecord,
  UnitRecord,
} from "../index/types";
import type { MemoryEntry } from "../memory/store";
import { findCallers, targetLabel, type CallEdge, type CallTarget } from "./calls";
import {
  isTestPath,
  exemplarSnippet,
  findConsumers,
  patternsForPath,
  procedureCallSites,
  tableRef,
  tableUsage,
  unitProcedures,
  unitTables,
  type Consumer,
  type SymbolDefinition,
} from "./queries";
import type { ChangeSource, Impact } from "./impact";
import type { HitKind, SearchHit } from "./search";
import type { TwinGroup } from "./twins";

const LIST_LIMIT = 25;

const list = (items: string[], limit = LIST_LIMIT): string[] =>
  items.length > limit ? [...items.slice(0, limit), `… ${items.length - limit} more`] : items;

const loc = (file: string, line?: number): string => (line ? `${file}:${line}` : file);

export const formatTable = (index: ContextIndex, table: TableRecord): string => {
  const usage = tableUsage(index, table);
  const out: string[] = [];
  out.push(`# table ${table.name}  symbol ${table.symbol}`);
  out.push(`owner: ${table.unit ?? "?"}  at ${loc(table.file, table.line)}`);
  if (table.roles.length) out.push(`roles: ${table.roles.join(", ")}`);
  if (table.fallback) out.push(`WARNING: columns unavailable (${table.fallback})`);
  if (table.columns.length) {
    out.push("");
    out.push("columns:");
    const width = Math.max(...table.columns.map((column) => column.name.length));
    for (const column of table.columns) {
      const type = column.mode ? `${column.type} (${column.mode})` : column.type;
      const flags = [
        column.primary ? "PK" : undefined,
        column.notNull && !column.primary ? "not null" : undefined,
        column.default !== undefined ? `default ${column.default}` : undefined,
        column.onUpdate ? "$onUpdate" : undefined,
        column.enumValues ? `enum(${column.enumValues.join("|")})` : undefined,
        column.role ? `[${column.role}]` : undefined,
      ].filter(Boolean);
      out.push(`  ${column.name.padEnd(width)}  ${type.padEnd(24)} ${flags.join("  ")}`.trimEnd());
    }
  }
  if (table.indexes.length) {
    out.push("");
    out.push("indexes:");
    for (const idx of table.indexes) {
      out.push(
        `  ${idx.unique ? "unique " : ""}${idx.name} (${idx.columns.join(", ")})${idx.partial ? " partial" : ""}`,
      );
    }
  }
  if (table.foreignKeys.length || usage.referencedBy.length) {
    out.push("");
    out.push("foreign keys:");
    for (const key of table.foreignKeys)
      out.push(
        `  ${key.columns.join(", ")} -> ${key.table}.${key.foreignColumns.join(", ")}${key.onDelete ? `  on delete ${key.onDelete}` : ""}${key.onUpdate ? `  on update ${key.onUpdate}` : ""}`,
      );
    for (const key of usage.referencedBy)
      out.push(
        `  ${key.from}.${key.columns.join(", ")} -> this${key.onDelete ? `  on delete ${key.onDelete}` : ""}`,
      );
  }
  out.push("");
  out.push(`writers (${usage.writers.length}):`);
  for (const writer of list(
    usage.writers.map(
      (entry) =>
        `  ${entry.file}  [${entry.ops.join(",")}]${isTestPath(entry.file) ? "  (test)" : ""}`,
    ),
  ))
    out.push(writer);
  if (!usage.writers.length)
    out.push(
      "  none found in source; writes through a library adapter that receives the schema, or through a dynamic table value, are not followed",
    );
  // Adapters and relation builders take the table as a value; their callers are indirect writers.
  const passedBy = findCallers(index, tableRef(table)).filter(
    (edge) => edge.kind === "ref" && !isTestPath(edge.caller.file),
  );
  if (passedBy.length) {
    out.push(`value uses by declaration (${passedBy.length}):`);
    for (const line of list(
      passedBy.map((edge) => `  ${edge.caller.file}  ${edge.caller.name}:${edge.line}`),
      12,
    ))
      out.push(line);
  }
  out.push(`readers importing the symbol (${usage.readers.length}):`);
  for (const reader of list(
    usage.readers.map((file) => `  ${file}`),
    12,
  ))
    out.push(reader);
  const patterns = patternsForPath(index, table.file);
  if (patterns.length) {
    out.push("");
    out.push(`patterns: ${patterns.map((pattern) => pattern.id).join(", ")}  (ctx pattern <id>)`);
  }
  return out.join("\n");
};

const procedureName = (procedure: ProcedureRecord): string =>
  procedure.path ?? `(unmounted ${[procedure.router, procedure.key].filter(Boolean).join(".")})`;

export const formatUnit = (index: ContextIndex, unit: UnitRecord): string => {
  const out: string[] = [];
  out.push(`# ${unit.kind} ${unit.name}`);
  out.push(`dir: ${unit.dir}`);
  out.push(
    `workspace deps (${unit.dependencies.length}): ${list(unit.dependencies, 30).join(", ") || "none"}`,
  );
  out.push(
    `workspace dependents (${unit.dependents.length}): ${list(unit.dependents, 30).join(", ") || "none"}`,
  );
  out.push(
    `entry points: ${
      Object.entries(unit.exports)
        .map(([subpath, target]) => `${subpath} -> ${target.slice(unit.dir.length + 1)}`)
        .join("  ") || "none"
    }`,
  );
  const paths = Object.keys(unit.paths);
  if (paths.length) out.push(`tsconfig paths: ${paths.join(" ")}`);
  out.push(
    `scripts: ${Object.keys(unit.scripts).join(" ") || "none"}${unit.hasTests ? "" : "  (no tests)"}`,
  );

  const tables = unitTables(index, unit);
  if (tables.length) {
    out.push("");
    out.push(`tables (${tables.length}):`);
    for (const table of tables) {
      out.push(
        `  ${table.name.padEnd(28)} ${table.columns.length ? `${table.columns.length} cols` : "cols ?"}  ${table.roles.join(", ")}`.trimEnd(),
      );
    }
    if (unit.schemaError) out.push(`  WARNING schema import failed: ${unit.schemaError}`);
  }

  const procedures = unitProcedures(index, unit);
  if (procedures.length) {
    out.push("");
    out.push(`procedures (${procedures.length}):`);
    const width = Math.min(40, Math.max(...procedures.map((p) => procedureName(p).length)));
    for (const procedure of procedures)
      out.push(
        `  ${procedureName(procedure).padEnd(width)}  ${procedure.base.padEnd(20)} ${procedure.stream ? "stream  " : ""}${loc(procedure.file, procedure.line)}`.trimEnd(),
      );
  }
  return out.join("\n");
};

/** One procedure with its schemas, middleware and the client lines that call it. */
export const formatProcedure = (index: ContextIndex, procedure: ProcedureRecord): string => {
  const out = [`# procedure ${procedureName(procedure)}  ${loc(procedure.file, procedure.line)}`];
  out.push(
    `declared as ${procedure.router}${procedure.key ? `.${procedure.key}` : ""} on ${procedure.base}${procedure.middleware.length ? ` with .use(${procedure.middleware.join(", ")})` : ""}`,
  );
  if (procedure.doc) out.push(`doc: ${procedure.doc}`);
  out.push(`input:  ${procedure.input ?? "(none)"}`);
  out.push(
    `output: ${procedure.output ?? "(not declared)"}${procedure.stream ? "  (event stream)" : ""}`,
  );
  const sites = procedureCallSites(index, procedure);
  out.push(`client call sites (${sites.length}, textual \`.${procedure.path ?? "?"}\` matches):`);
  out.push(
    ...list(
      sites.map(
        (site) =>
          `  ${loc(site.file, site.line)}${isTestPath(site.file) ? "  (test)" : ""}  ${site.text.slice(0, 100)}`,
      ),
      30,
    ),
  );
  if (!procedure.path) out.push("not reachable from appRouter, so no client can call it");
  return out.join("\n");
};

export const formatSymbols = (
  index: ContextIndex,
  name: string,
  definitions: SymbolDefinition[],
): string => {
  if (!definitions.length)
    return `no exported symbol named "${name}" (search is exact and case-sensitive)`;
  const out: string[] = [];
  for (const definition of definitions) {
    const consumers = findConsumers(index, { file: definition.file, name });
    out.push(
      `# ${definition.kind} ${name}  ${loc(definition.file, definition.line)}${definition.endLine > definition.line ? `-${definition.endLine}` : ""}`,
    );
    out.push(
      `owner: ${definition.unit ?? "?"}  exposed as: ${definition.entryPoints.join(", ") || "(internal to the package)"}`,
    );
    if (definition.doc) out.push(`doc: ${definition.doc}`);
    out.push(formatConsumers(consumers));
    out.push("");
  }
  return out.join("\n").trimEnd();
};

export const formatConsumers = (consumers: Consumer[]): string => {
  const runtime = consumers.filter((consumer) => !consumer.typeOnly);
  const typeOnly = consumers.filter((consumer) => consumer.typeOnly);
  const byUnit = new Map<string, number>();
  for (const consumer of runtime)
    byUnit.set(consumer.unit ?? "?", (byUnit.get(consumer.unit ?? "?") ?? 0) + 1);
  const out: string[] = [];
  const dynamic = runtime.filter((consumer) => consumer.dynamic).length;
  out.push(
    `consumers: ${runtime.length} runtime${dynamic ? ` (${dynamic} via import())` : ""}, ${typeOnly.length} type-only`,
  );
  if (byUnit.size)
    out.push(
      `  by package: ${[...byUnit.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([unit, count]) => `${unit} (${count})`)
        .join(", ")}`,
    );
  out.push(
    ...list(
      runtime.map(
        (consumer) =>
          `  ${consumer.file}${isTestPath(consumer.file) ? "  (test)" : ""}${consumer.dynamic ? "  (import())" : ""}`,
      ),
    ),
  );
  return out.join("\n");
};

export const formatPattern = (index: ContextIndex, pattern: PatternRecord): string => {
  const snippet = exemplarSnippet(index, pattern);
  const out: string[] = [`# pattern ${pattern.id} — ${pattern.title}`];
  out.push(`applies to: ${pattern.applies.join(", ")}`);
  if (pattern.decisions.length) {
    out.push(
      `decisions: ${pattern.decisions
        .map((id) => {
          const adr = index.adrs.find((candidate) => candidate.id === id);
          return adr ? `${id} (${adr.status})` : id;
        })
        .join(", ")}`,
    );
  }
  if (pattern.reference) out.push(`novogent reference: ${pattern.reference}`);
  if (pattern.notes) out.push(`notes: ${pattern.notes}`);
  if (pattern.companions.length) {
    out.push("companions (must change together):");
    for (const companion of pattern.companions) out.push(`  - ${companion}`);
  }
  out.push("");
  if (snippet.missing) {
    out.push(`WARNING exemplar unavailable: ${snippet.file} — ${snippet.missing}`);
  } else {
    out.push(
      `exemplar ${snippet.file}:${snippet.startLine}-${snippet.endLine}${snippet.truncated ? " (truncated; open the file for the rest)" : ""}`,
    );
    out.push("```ts");
    out.push(...snippet.lines);
    out.push("```");
  }
  return out.join("\n");
};

export const formatMemory = (entry: MemoryEntry): string =>
  [
    `# ${entry.title}  [${entry.type}]  ${entry.file}`,
    `scope: ${entry.scope.join(", ")}  verified ${entry.verified}${entry.links.length ? `  links: ${entry.links.join(", ")}` : ""}`,
    entry.body.replace(/^#\s+.+\n/, "").trim(),
  ].join("\n");

const definitionLine = (index: ContextIndex, ref: SymbolRef): string =>
  loc(
    ref.file,
    index.files[ref.file]?.exports.find(
      (entry) => entry.name === ref.name && entry.kind !== "reexport",
    )?.line,
  );

const kindCounts = (edges: CallEdge[]): string =>
  (["call", "jsx", "ref"] as const)
    .map((kind) => [kind, edges.filter((edge) => edge.kind === kind).length])
    .filter(([, count]) => count)
    .map(([kind, count]) => `${kind} ${count}`)
    .join(", ");

export const formatCallers = (
  index: ContextIndex,
  definition: CallTarget,
  edges: CallEdge[],
): string => {
  const byFile = new Map<string, CallEdge[]>();
  for (const edge of edges)
    byFile.set(edge.caller.file, [...(byFile.get(edge.caller.file) ?? []), edge]);
  const files = [...byFile.keys()].sort(
    (a, b) => Number(isTestPath(a)) - Number(isTestPath(b)) || a.localeCompare(b),
  );
  const tests = files.filter(isTestPath).length;
  const out = [`# callers of ${targetLabel(definition)}  ${definitionLine(index, definition)}`];
  out.push(
    edges.length
      ? `${edges.length} uses in ${files.length} files${tests ? ` (${tests} test)` : ""}: ${kindCounts(edges)}`
      : "no static uses (registries, dynamic imports and method calls on values are not followed)",
  );
  const lines = files.flatMap((file) => [
    `  ${file}${isTestPath(file) ? "  (test)" : ""}`,
    ...(byFile.get(file) ?? []).map(
      (edge) =>
        `    ${edge.caller.name}:${edge.line}  ${edge.kind}${edge.written !== targetLabel(definition) ? ` as ${edge.written}` : ""}`,
    ),
  ]);
  out.push(...list(lines, 80));
  return out.join("\n");
};

export const formatCallees = (
  index: ContextIndex,
  definition: CallTarget,
  edges: CallEdge[],
): string => {
  const out = [`# callees of ${definition.name}  ${definitionLine(index, definition)}`];
  // Uses are attributed to top-level declarations, so a member's callees are its holder's.
  if (definition.property)
    out.push(`uses of all of ${definition.name}, not only ${targetLabel(definition)}`);
  if (!edges.length) {
    out.push("no uses of imported or top-level names");
    return out.join("\n");
  }
  out.push(`${edges.length} uses: ${kindCounts(edges)}`);
  const width = Math.min(32, Math.max(...edges.map((edge) => edge.written.length)));
  out.push(
    ...list(
      edges.map((edge) => {
        const where = edge.external
          ? `${edge.external}  (package)`
          : edge.callee?.file === definition.file
            ? `(same file) ${edge.callee.name}`
            : edge.callee
              ? `${definitionLine(index, edge.callee)}${edge.callee.name !== edge.written.split(".").pop() ? `  ${edge.callee.name}` : ""}`
              : "(unresolved)";
        return `  ${edge.kind.padEnd(4)} ${edge.written.padEnd(width)}  ${where}  :${edge.line}`;
      }),
      80,
    ),
  );
  return out.join("\n");
};

const describeSource = (source: ChangeSource): string =>
  source.kind === "paths"
    ? source.paths.join(", ")
    : source.kind === "staged"
      ? "the staged diff"
      : source.kind === "since"
        ? `the diff from ${source.ref} to the working tree`
        : "every uncommitted change, other contributors' included";

export const formatImpact = (source: ChangeSource, impact: Impact, depth: number): string => {
  const out = [`# impact of ${describeSource(source)}`];
  if (!impact.changed.length) {
    out.push("no indexed declaration changed");
    if (impact.unindexed.length) out.push(`not indexed: ${impact.unindexed.join(", ")}`);
    return out.join("\n");
  }
  const byFile = new Map<string, string[]>();
  for (const ref of impact.changed)
    byFile.set(ref.file, [...(byFile.get(ref.file) ?? []), ref.name]);
  out.push(`changed: ${impact.changed.length} declarations in ${byFile.size} files`);
  out.push(
    ...list(
      [...byFile].map(([file, names]) => `  ${file}  ${names.join(", ")}`),
      40,
    ),
  );
  const outside = Object.entries(impact.outside);
  if (outside.length)
    out.push(
      `  lines outside declarations (imports, comments): ${outside.map(([file, count]) => `${file} ${count}`).join(", ")}`,
    );
  if (impact.unindexed.length)
    out.push(`  not indexed (non-source, generated or deleted): ${impact.unindexed.length}`);
  out.push("");
  const directFiles = new Set(impact.direct.map((edge) => edge.caller.file));
  out.push(`direct callers: ${impact.direct.length} uses in ${directFiles.size} files`);
  out.push(
    ...list(
      impact.direct.map(
        (edge) =>
          `  ${loc(edge.caller.file, edge.line)}  ${edge.caller.name}  ${edge.kind} ${edge.written}`,
      ),
      40,
    ),
  );
  const reachedFiles = new Set(impact.reached.map((entry) => entry.ref.file));
  const reachedTests = [...reachedFiles].filter(isTestPath).length;
  out.push(
    `reached within ${depth} levels: ${impact.reached.length} declarations in ${reachedFiles.size} files${reachedTests ? ` (${reachedTests} test)` : ""}${impact.truncated ? ", truncated" : ""}`,
  );
  if (impact.typeImporters.length) {
    out.push(`type-only consumers (${impact.typeImporters.length}):`);
    out.push(
      ...list(
        impact.typeImporters.map((file) => `  ${file}`),
        12,
      ),
    );
  }
  out.push("");
  out.push(`checks for ${impact.packages.length} packages:`);
  for (const pkg of impact.packages) {
    if (pkg.typecheck) out.push(`  pnpm --filter ${pkg.name} check-types`);
    else if (!pkg.tests.length)
      out.push(`  ${pkg.name}: no check-types script and no affected test file`);
    if (!pkg.tests.length) continue;
    out.push(
      pkg.runsFiles
        ? `  pnpm --filter ${pkg.name} test ${pkg.tests.join(" ")}`
        : `  pnpm --filter ${pkg.name} test  (covers ${pkg.tests.length} affected test files)`,
    );
  }
  out.push(
    "limits: syntactic call graph; method calls on local values, registries and computed imports are not followed.",
  );
  return out.join("\n");
};

export const formatTwins = (groups: TwinGroup[], threshold: number): string => {
  if (!groups.length)
    return `no exported name has near-identical bodies in two units at similarity ${threshold}`;
  const hidden = groups.filter((group) => group.belowCloneGate).length;
  const out = [
    `# twins: ${groups.length} exported names defined near-identically in several units (${hidden} too small for dupes:check)`,
  ];
  for (const group of groups) {
    out.push(
      `${group.name}  ${group.definitions.length} copies, similarity ≥ ${group.similarity.toFixed(2)}${group.belowCloneGate ? ", below the clone gate" : ""}`,
    );
    out.push(
      ...list(
        group.definitions.map(
          (definition) =>
            `  ${loc(definition.file, definition.line)}  ${definition.unit}  ${definition.tokens} tokens`,
        ),
        12,
      ),
    );
  }
  out.push("a twin is a candidate for one owner; a deliberate per-platform copy can be intended.");
  return out.join("\n");
};

/** The query that takes a hit's name for the full record. */
const FOLLOW_UP: Partial<Record<HitKind, string>> = {
  symbol: "ctx symbol",
  table: "ctx table",
  route: "ctx consumers",
  unit: "ctx unit",
  pattern: "ctx pattern",
  decision: "ctx adr",
};

export const formatSearch = (query: string, hits: SearchHit[], total: number): string => {
  if (!hits.length) return `nothing matches "${query}" (lexical: try the words the code uses)`;
  const out = [`# find "${query}"  ${hits.length} of ${total} matches`];
  const width = Math.min(40, Math.max(...hits.map((hit) => hit.name.length)));
  for (const hit of hits) {
    const where = hit.file ? `  ${loc(hit.file, hit.line)}` : "";
    out.push(`${hit.kind.padEnd(10)} ${hit.name.padEnd(width)}${where}`);
    if (hit.detail) out.push(`${" ".repeat(11)}${hit.detail}`);
  }
  const kinds = [...new Set(hits.map((hit) => hit.kind))];
  const follow = kinds
    .map((kind) => FOLLOW_UP[kind])
    .filter((command): command is string => Boolean(command));
  if (follow.length) out.push(`next: ${[...new Set(follow)].join(" | ")} <name>`);
  return out.join("\n");
};
