/**
 * Shape of the repository knowledge index.
 *
 * Everything here is derived from source; nothing is hand-maintained except
 * `patterns` (curated exemplar pointers) and the memory entries served by the
 * memory store. Paths are repository-relative with forward slashes.
 */

export type UnitKind = "app" | "package" | "tooling";

export interface ImportName {
  imported: string;
  local: string;
  /** `import { type X }` inside an otherwise runtime import. */
  typeOnly?: boolean;
}

export interface ImportRecord {
  specifier: string;
  names: ImportName[];
  namespace?: string;
  default?: string;
  typeOnly: boolean;
  /** `import("…")` with a literal specifier; which exports it reads is not known statically. */
  dynamic?: boolean;
  /** Repository-relative file the specifier resolves to, when resolvable. */
  resolved?: string;
}

export type ExportKind =
  | "const"
  | "function"
  | "class"
  | "type"
  | "interface"
  | "enum"
  | "reexport"
  | "star";

export interface ExportRecord {
  name: string;
  kind: ExportKind;
  line: number;
  endLine: number;
  /** First sentence of the JSDoc summary, when present. */
  doc?: string;
  /** Re-export source specifier for `reexport` and `star` kinds. */
  from?: string;
  /** Original name for aliased re-exports. */
  source?: string;
  /** Repository-relative file `from` resolves to. */
  resolvedFrom?: string;
}

export interface TableWriteRecord {
  /** Local identifier used at the call site; the namespace import for `insert(schema.table)`. */
  local: string;
  member?: string;
  op: "insert" | "update" | "delete";
  line: number;
  /** Definition of the table symbol after import resolution. */
  definition?: SymbolRef;
}

export interface SymbolRef {
  file: string;
  name: string;
}

/**
 * One oRPC procedure: a `base.input(…).output(…).handler(…)` chain held by a
 * key of a router object literal. `path` is the dotted client path once the
 * router is reached from the API root (`bots.list`); it stays unset for a
 * router nothing composes.
 */
export interface ProcedureRecord {
  /** Top-level declaration holding the router object, e.g. `botsRouter`. */
  router: string;
  /** Key inside that router, dotted for inline nested objects. */
  key: string;
  /** Identifier the chain starts from, e.g. `protectedProcedure`. */
  base: string;
  /** Middleware names passed to `.use(…)` in the chain. */
  middleware: string[];
  /** Source text of the `.input(…)` argument, whitespace collapsed. */
  input?: string;
  /** Source text of the `.output(…)` argument, whitespace collapsed. */
  output?: string;
  /** The output is an `eventIterator(…)`: the procedure streams. */
  stream: boolean;
  doc?: string;
  file: string;
  line: number;
  endLine: number;
  path?: string;
}

/** A router key whose value is another router: `bots: botsRouter`, `{ bots }` or a spread (`key` empty). */
export interface RouterRefRecord {
  router: string;
  key: string;
  target: string;
  line: number;
}

export type CallKind = "call" | "jsx" | "ref";

/**
 * A value use of an imported or top-level identifier inside one top-level
 * declaration. `ref` is a non-call use, such as a handler passed in a config,
 * which is how registrations reach their targets. Recorded once per
 * caller, target and kind, at the first line.
 */
export interface CallRecord {
  /** Enclosing top-level declaration, `default`, or `(module)` for top-level statements. */
  from: string;
  /** Local identifier at the use site; a namespace import's local for `ns.member`; the specifier for `import()`, with the destructured export in `member`. */
  to: string;
  member?: string;
  /** Member invoked on a non-namespace name, `listBots` in `hub.listBots()` when `hub` is tracked; `kind` describes that invocation. */
  property?: string;
  /** Set for a dynamic `import()` of the specifier in `to`. */
  dynamic?: boolean;
  kind: CallKind;
  line: number;
}

export interface FileRecord {
  path: string;
  hash: string;
  unit?: string;
  imports: ImportRecord[];
  exports: ExportRecord[];
  calls: CallRecord[];
  /** Top-level `const name = target` or `= target(...)`. */
  aliases: { name: string; target: string }[];
  writes: TableWriteRecord[];
  procedures: ProcedureRecord[];
  routerRefs: RouterRefRecord[];
  /**
   * Line span of every top-level declaration, exported or not, under the name
   * call records use for it (`(module)` for other statements), so a changed
   * line maps to the declaration whose callers it affects.
   */
  declarations: { name: string; line: number; endLine: number }[];
  /** `sqliteTable("name", …)` declarations found by AST, used as fallback and for line numbers. */
  tableDeclarations: { symbol: string; name: string; line: number }[];
}

export interface ColumnRecord {
  name: string;
  prop: string;
  /** SQLite storage type, e.g. `text` or `integer`. */
  type: string;
  /** Drizzle mode of the column, e.g. `timestamp_ms` or `boolean`. */
  mode?: string;
  notNull: boolean;
  primary: boolean;
  hasDefault: boolean;
  default?: string;
  /** `$onUpdate(…)` sets the value on every update. */
  onUpdate?: boolean;
  enumValues?: string[];
  role?: string;
}

export interface IndexRecord {
  name: string;
  unique: boolean;
  columns: string[];
  partial: boolean;
}

export interface ForeignKeyRecord {
  name: string;
  columns: string[];
  /** Database name of the referenced table. */
  table: string;
  foreignColumns: string[];
  onDelete?: string;
  onUpdate?: string;
}

export interface TableRecord {
  name: string;
  symbol: string;
  file: string;
  line?: number;
  unit?: string;
  columns: ColumnRecord[];
  indexes: IndexRecord[];
  foreignKeys: ForeignKeyRecord[];
  roles: string[];
  /** Set when the runtime import failed and columns came from the AST fallback. */
  fallback?: string;
}

export interface UnitRecord {
  name: string;
  dir: string;
  kind: UnitKind;
  /** Export map with `*` patterns kept as patterns, targets repository-relative. */
  exports: Record<string, string>;
  /** `compilerOptions.paths` of the unit's tsconfig, targets repository-relative. */
  paths: Record<string, string[]>;
  scripts: Record<string, string>;
  dependencies: string[];
  dependents: string[];
  hasTests: boolean;
  schemaEntry?: string;
  schemaError?: string;
}

export interface PatternRecord {
  id: string;
  title: string;
  applies: string[];
  exemplar: { file: string; symbol?: string };
  companions: string[];
  decisions: string[];
  /** The Novogent skill's reference that owns the construction. */
  reference?: string;
  notes?: string;
}

export interface AdrRecord {
  id: string;
  title: string;
  status: string;
  file: string;
  /** Reference whose Decisions section holds the record, or the area its catalog row names. */
  owner?: string;
  /** References that link this decision, the owner first. */
  references: string[];
}

/** One `references/<name>.md` of the Novogent skill. */
export interface ReferenceRecord {
  name: string;
  file: string;
  /** Every decision the reference links. */
  decisions: string[];
  /** The decisions its Decisions section lists. */
  owns: string[];
}

export interface ContextIndex {
  version: 1;
  builtAt: string;
  units: Record<string, UnitRecord>;
  files: Record<string, FileRecord>;
  tables: TableRecord[];
  patterns: PatternRecord[];
  adrs: AdrRecord[];
  references: ReferenceRecord[];
}
