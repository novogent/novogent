import type { BuildStats } from "../../src/index/build";
import type { ContextIndex, FileRecord, TableRecord, UnitRecord } from "../../src/index/types";

/**
 * Hand-built index standing in for a real build: the command layer must be
 * testable without scanning a checkout, so nothing here touches the tree
 * except the exemplar file, which is read for real.
 */
export const file = (path: string, overrides: Partial<FileRecord> = {}): FileRecord => ({
  path,
  hash: "0",
  imports: [],
  exports: [],
  calls: [],
  aliases: [],
  writes: [],
  procedures: [],
  routerRefs: [],
  declarations: [],
  tableDeclarations: [],
  ...overrides,
});

const SCHEMA = "packages/widgets/src/schema.ts";
const ROUTER = "packages/widgets/src/router.ts";
const CONSUMER = "packages/widgets/src/actions.ts";

export const widget: TableRecord = {
  name: "widget",
  symbol: "widget",
  file: SCHEMA,
  line: 12,
  unit: "@novogent/widgets",
  columns: [
    {
      name: "id",
      prop: "id",
      type: "text",
      notNull: true,
      primary: true,
      hasDefault: false,
      role: "id",
    },
    {
      name: "owner_id",
      prop: "ownerId",
      type: "text",
      notNull: true,
      primary: false,
      hasDefault: false,
      role: "reference",
    },
    {
      name: "created_at",
      prop: "createdAt",
      type: "integer",
      mode: "timestamp_ms",
      notNull: true,
      primary: false,
      hasDefault: true,
      default: "sql (unixepoch())",
      role: "timestamp",
    },
  ],
  indexes: [{ name: "widget_owner_idx", unique: false, columns: ["owner_id"], partial: false }],
  foreignKeys: [
    {
      name: "widget_owner_id_owner_id_fk",
      columns: ["owner_id"],
      table: "owner",
      foreignColumns: ["id"],
      onDelete: "cascade",
    },
  ],
  roles: [],
};

export const unit: UnitRecord = {
  name: "@novogent/widgets",
  dir: "packages/widgets",
  kind: "package",
  exports: { ".": "packages/widgets/src/index.ts" },
  paths: {},
  scripts: { test: "node --test src/*.test.ts", "check-types": "tsc -b" },
  dependencies: ["@novogent/db"],
  dependents: [],
  hasTests: true,
  schemaEntry: SCHEMA,
};

export const index: ContextIndex = {
  version: 1,
  builtAt: "2026-11-28T00:00:00.000Z",
  units: { [unit.name]: unit },
  files: {
    [SCHEMA]: file(SCHEMA, {
      unit: unit.name,
      exports: [{ name: "widget", kind: "const", line: 12, endLine: 30 }],
      tableDeclarations: [{ symbol: "widget", name: "widget", line: 12 }],
    }),
    [ROUTER]: file(ROUTER, {
      unit: unit.name,
      exports: [{ name: "widgetsRouter", kind: "const", line: 5, endLine: 20 }],
      procedures: [
        {
          router: "widgetsRouter",
          key: "list",
          base: "protectedProcedure",
          middleware: [],
          output: "z.array(widgetSchema)",
          stream: false,
          doc: "Every widget of the company.",
          file: ROUTER,
          line: 6,
          endLine: 9,
          path: "widgets.list",
        },
      ],
    }),
    [CONSUMER]: file(CONSUMER, {
      unit: unit.name,
      imports: [
        {
          specifier: "./schema",
          names: [{ imported: "widget", local: "widget" }],
          typeOnly: false,
          resolved: SCHEMA,
        },
      ],
      writes: [
        { local: "widget", op: "insert", line: 40, definition: { file: SCHEMA, name: "widget" } },
      ],
    }),
    "tooling/context/src/commands.ts": file("tooling/context/src/commands.ts", {
      exports: [{ name: "tableCommand", kind: "const", line: 1, endLine: 3 }],
    }),
  },
  tables: [widget],
  patterns: [
    {
      id: "fixture-exemplar",
      title: "Fixture exemplar",
      applies: ["packages/*/src/schema.ts"],
      exemplar: { file: "tooling/context/src/commands.ts", symbol: "tableCommand" },
      companions: [],
      decisions: [],
    },
  ],
  adrs: [
    {
      id: "ADR-010",
      title: "Fixture decision about widget storage",
      status: "Accepted",
      file: ".agents/skills/novogent/decisions/010-fixture.md",
      owner: "data",
      references: ["data"],
    },
  ],
  references: [
    {
      name: "data",
      file: ".agents/skills/novogent/references/data.md",
      decisions: ["ADR-010"],
      owns: ["ADR-010"],
    },
  ],
};

export const stats: BuildStats = {
  files: 4,
  parsed: 4,
  schemaEntries: 1,
  schemaImported: 1,
  durationMs: 1,
};

export const fixture: { index: ContextIndex; stats: BuildStats } = { index, stats };

export const paths = { SCHEMA, ROUTER, CONSUMER };
