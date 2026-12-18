import { createExportResolver } from "../index/build";
import { matchesGlob, readRepoFile, repoFileExists } from "../index/paths";
import type {
  ContextIndex,
  ForeignKeyRecord,
  PatternRecord,
  ProcedureRecord,
  SymbolRef,
  TableRecord,
  UnitRecord,
} from "../index/types";

export const isTestPath = (path: string): boolean =>
  /(^|\/)(tests?|__tests__)\/|\.(test|spec)\.[cm]?[jt]sx?$/.test(path);

export const sameRef = (a: SymbolRef | undefined, b: SymbolRef | undefined): boolean =>
  Boolean(a && b && a.file === b.file && a.name === b.name);

export const tableRef = (table: TableRecord): SymbolRef => ({
  file: table.file,
  name: table.symbol,
});

/** Tables matching a database name or Drizzle export; exact matches win over substrings. */
export const findTables = (index: ContextIndex, query: string): TableRecord[] => {
  const lowered = query.toLowerCase();
  const exact = index.tables.filter(
    (table) => table.name === lowered || table.symbol.toLowerCase() === lowered,
  );
  if (exact.length) return exact;
  return index.tables.filter(
    (table) => table.name.includes(lowered) || table.symbol.toLowerCase().includes(lowered),
  );
};

/** A unit by package name, by its short name (`hermes` for `@novogent/hermes`) or by directory. */
export const findUnit = (index: ContextIndex, query: string): UnitRecord | undefined => {
  const lowered = query.toLowerCase().replace(/\/+$/, "");
  const units = Object.values(index.units);
  return (
    index.units[query] ??
    units.find((unit) => unit.name.toLowerCase() === `@novogent/${lowered}`) ??
    units.find((unit) => unit.dir === lowered) ??
    units.find((unit) => unit.dir.endsWith(`/${lowered}`))
  );
};

export interface TableUsage {
  writers: { file: string; ops: string[] }[];
  readers: string[];
  /** Foreign keys of other tables that point at this one. */
  referencedBy: (ForeignKeyRecord & { from: string })[];
}

export const tableUsage = (index: ContextIndex, table: TableRecord): TableUsage => {
  const ref = tableRef(table);
  const resolveExport = createExportResolver(index.files);
  const writers = new Map<string, Set<string>>();
  const readers = new Set<string>();
  for (const record of Object.values(index.files)) {
    for (const write of record.writes) {
      if (sameRef(write.definition, ref)) {
        writers.set(record.path, (writers.get(record.path) ?? new Set()).add(write.op));
      }
    }
    for (const entry of record.imports) {
      if (!entry.resolved || entry.typeOnly) continue;
      for (const name of entry.names) {
        if (
          !name.typeOnly &&
          name.imported === table.symbol &&
          sameRef(resolveExport(entry.resolved, name.imported), ref)
        ) {
          readers.add(record.path);
        }
      }
      if (entry.namespace && sameRef(resolveExport(entry.resolved, table.symbol), ref)) {
        // A namespace passed whole (`drizzleAdapter(db, { schema })`) hands over every table.
        const read = record.calls.some(
          (call) =>
            call.to === entry.namespace &&
            !call.dynamic &&
            (call.member === table.symbol || call.member === undefined),
        );
        if (read && !entry.typeOnly) readers.add(record.path);
      }
    }
  }
  for (const file of writers.keys()) readers.delete(file);
  const sourceFirst = (a: string, b: string): number =>
    Number(isTestPath(a)) - Number(isTestPath(b)) || a.localeCompare(b);
  const referencedBy = index.tables.flatMap((other) =>
    other.foreignKeys
      .filter((key) => key.table === table.name)
      .map((key) => ({ ...key, from: other.name })),
  );
  return {
    writers: [...writers.entries()]
      .map(([file, ops]) => ({ file, ops: [...ops].sort() }))
      .sort((a, b) => sourceFirst(a.file, b.file)),
    readers: [...readers].sort(sourceFirst),
    referencedBy,
  };
};

export interface SymbolDefinition {
  file: string;
  name: string;
  kind: string;
  line: number;
  endLine: number;
  doc?: string;
  unit?: string;
  entryPoints: string[];
}

/** The import specifiers a unit's export map gives a file, with `*` patterns filled in. */
const entryPointsFor = (
  unit: UnitRecord,
  file: string,
  name: string,
  resolveExport: ReturnType<typeof createExportResolver>,
): string[] => {
  const points: string[] = [];
  for (const [subpath, target] of Object.entries(unit.exports)) {
    const specifier = (captured: string): string => {
      const sub = subpath.replace("*", captured);
      return sub === "." ? unit.name : `${unit.name}/${sub.slice(2)}`;
    };
    if (target.includes("*")) {
      const [prefix = "", suffix = ""] = target.split("*");
      const stem = /\.[cm]?[jt]sx?$/.test(suffix) ? file : file.replace(/\.[cm]?[jt]sx?$/, "");
      if (stem.startsWith(prefix) && stem.endsWith(suffix))
        points.push(specifier(stem.slice(prefix.length, stem.length - suffix.length)));
      continue;
    }
    const resolved = resolveExport(target, name);
    if (resolved && resolved.file === file && resolved.name === name) points.push(specifier(""));
  }
  return points;
};

/** Declared symbols named `name`, with the package entry points that expose them. */
export const findSymbols = (index: ContextIndex, name: string): SymbolDefinition[] => {
  const resolveExport = createExportResolver(index.files);
  const definitions: SymbolDefinition[] = [];
  for (const record of Object.values(index.files)) {
    for (const entry of record.exports) {
      if (entry.name !== name || entry.kind === "reexport" || entry.kind === "star") continue;
      const unit = record.unit ? index.units[record.unit] : undefined;
      definitions.push({
        file: record.path,
        name,
        kind: entry.kind,
        line: entry.line,
        endLine: entry.endLine,
        doc: entry.doc,
        unit: record.unit,
        entryPoints: unit ? entryPointsFor(unit, record.path, name, resolveExport) : [],
      });
    }
  }
  return definitions;
};

export interface Consumer {
  file: string;
  unit?: string;
  typeOnly: boolean;
  /** Reached only through `import()`, which may read any export of the module. */
  dynamic?: boolean;
}

/**
 * Files importing the symbol, following barrels and package entry points to
 * the declaring file. Namespace imports count when the file reads the member;
 * a dynamic `import()` counts for the exports it destructures, or for every
 * export when the module object escapes whole.
 */
export const findConsumers = (index: ContextIndex, definition: SymbolRef): Consumer[] => {
  const resolveExport = createExportResolver(index.files);
  const reaches = (file: string, name: string): boolean =>
    sameRef(resolveExport(file, name), definition);
  const consumers: Consumer[] = [];
  for (const record of Object.values(index.files)) {
    if (record.path === definition.file) continue;
    let runtime = false;
    let types = false;
    let dynamic = false;
    for (const entry of record.imports) {
      if (!entry.resolved) continue;
      const resolved = entry.resolved;
      if (entry.dynamic) {
        const members = record.calls
          .filter((call) => call.dynamic && call.to === entry.specifier)
          .map((call) => call.member);
        const whole = members.length === 0 || members.some((member) => member === undefined);
        if (
          whole
            ? resolved === definition.file || reaches(resolved, definition.name)
            : members.some((member) => member !== undefined && reaches(resolved, member))
        )
          dynamic = true;
        continue;
      }
      const names = entry.default
        ? [...entry.names, { imported: "default", local: entry.default }]
        : entry.names;
      for (const name of names) {
        if (!reaches(resolved, name.imported)) continue;
        if (entry.typeOnly || ("typeOnly" in name && name.typeOnly)) types = true;
        else runtime = true;
      }
      if (entry.namespace && reaches(resolved, definition.name)) {
        // A member read, or the namespace passed whole as a value, is a runtime use.
        const read = record.calls.some(
          (call) =>
            call.to === entry.namespace &&
            !call.dynamic &&
            (call.member === undefined || reaches(resolved, call.member)),
        );
        if (read && !entry.typeOnly) runtime = true;
        else types = true;
      }
    }
    if (runtime || types || dynamic)
      consumers.push({
        file: record.path,
        unit: record.unit,
        typeOnly: !runtime && !dynamic,
        ...(dynamic && !runtime ? { dynamic: true } : {}),
      });
  }
  return consumers.sort((a, b) => a.file.localeCompare(b.file));
};

export const allProcedures = (index: ContextIndex): ProcedureRecord[] =>
  Object.values(index.files)
    .flatMap((record) => record.procedures)
    .sort(
      (a, b) =>
        (a.path ?? `~${a.router}.${a.key}`).localeCompare(b.path ?? `~${b.router}.${b.key}`) ||
        a.file.localeCompare(b.file),
    );

/** Procedures named by client path (`bots.list`) or by `router.key` (`botsRouter.list`). */
export const findProcedures = (index: ContextIndex, query: string): ProcedureRecord[] =>
  allProcedures(index).filter(
    (procedure) =>
      procedure.path === query || [procedure.router, procedure.key].join(".") === query,
  );

export interface CallSite {
  file: string;
  unit?: string;
  line: number;
  text: string;
}

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Lines that reach a procedure through a client: a `.bots.list` member access
 * outside the router files. Textual, because the client (`orpc`, `client`,
 * a hook parameter) is a value the syntactic graph does not follow.
 */
export const procedureCallSites = (index: ContextIndex, procedure: ProcedureRecord): CallSite[] => {
  if (!procedure.path) return [];
  const pattern = new RegExp(
    `\\.\\s*${procedure.path.split(".").map(escape).join("\\s*\\.\\s*")}(?![\\w$])`,
  );
  const routerFiles = new Set(
    Object.values(index.files)
      .filter((record) => record.procedures.length || record.routerRefs.length)
      .map((record) => record.path),
  );
  const sites: CallSite[] = [];
  for (const record of Object.values(index.files)) {
    if (routerFiles.has(record.path)) continue;
    let content: string;
    try {
      content = readRepoFile(record.path);
    } catch {
      continue;
    }
    if (!pattern.test(content)) continue;
    content.split("\n").forEach((text, position) => {
      if (pattern.test(text))
        sites.push({ file: record.path, unit: record.unit, line: position + 1, text: text.trim() });
    });
  }
  return sites.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
};

export const unitProcedures = (index: ContextIndex, unit: UnitRecord): ProcedureRecord[] =>
  allProcedures(index).filter((procedure) => index.files[procedure.file]?.unit === unit.name);

export const unitTables = (index: ContextIndex, unit: UnitRecord): TableRecord[] =>
  index.tables.filter((table) => table.unit === unit.name);

export const patternsForPath = (index: ContextIndex, path: string): PatternRecord[] =>
  index.patterns.filter((pattern) => pattern.applies.some((glob) => matchesGlob(path, glob)));

export interface ExemplarSnippet {
  file: string;
  startLine: number;
  endLine: number;
  lines: string[];
  truncated: boolean;
  missing?: string;
}

const MAX_SNIPPET_LINES = 60;

/** The exemplar's source span, located by symbol so the pointer survives edits above it. */
export const exemplarSnippet = (index: ContextIndex, pattern: PatternRecord): ExemplarSnippet => {
  const { file, symbol } = pattern.exemplar;
  if (!repoFileExists(file))
    return {
      file,
      startLine: 0,
      endLine: 0,
      lines: [],
      truncated: false,
      missing: "file not found",
    };
  const record = index.files[file];
  let start = 1;
  let end: number | undefined;
  if (symbol) {
    const entry = record?.exports.find(
      (candidate) => candidate.name === symbol && candidate.kind !== "reexport",
    );
    const declaration = record?.tableDeclarations.find((candidate) => candidate.symbol === symbol);
    if (entry) {
      start = entry.line;
      end = entry.endLine;
    } else if (declaration) {
      start = declaration.line;
    } else {
      return {
        file,
        startLine: 0,
        endLine: 0,
        lines: [],
        truncated: false,
        missing: `symbol "${symbol}" not exported from file`,
      };
    }
  }
  const all = readRepoFile(file).split("\n");
  const last = end ?? all.length;
  const slice = all.slice(start - 1, last);
  const truncated = slice.length > MAX_SNIPPET_LINES;
  return {
    file,
    startLine: start,
    endLine: truncated ? start + MAX_SNIPPET_LINES - 1 : last,
    lines: truncated ? slice.slice(0, MAX_SNIPPET_LINES) : slice,
    truncated,
  };
};

export const searchAdrs = (index: ContextIndex, query: string) => {
  const lowered = query.toLowerCase();
  const id = lowered.match(/^(?:adr-?)?(\d{1,3})$/)?.[1];
  if (id) {
    const padded = `ADR-${id.padStart(3, "0")}`;
    return index.adrs.filter((adr) => adr.id === padded);
  }
  const words = lowered.split(/\s+/).filter(Boolean);
  return index.adrs.filter((adr) =>
    words.every(
      (word) =>
        adr.title.toLowerCase().includes(word) ||
        adr.file.includes(word) ||
        (adr.owner ?? "").includes(word),
    ),
  );
};
