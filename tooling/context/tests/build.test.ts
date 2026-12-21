import { execFile } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, describe, expect, it } from "vitest";

import {
  createWorkspace,
  linkDrizzle,
  manifest,
  removeWorkspace,
  writeFiles,
} from "./helpers/workspace";

const AUTH_SCHEMA = (extra = "") => `import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** People who sign in. */
export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .default(sql\`(unixepoch())\`)
    .notNull(),${extra}
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);
`;

// A small Novogent-shaped workspace: wildcard export maps, tsconfig paths, an oRPC root and a SQLite schema.
const FILES: Record<string, string> = {
  "pnpm-workspace.yaml": "packages:\n  - apps/*\n  - packages/*\n  - tooling/*\n",
  "packages/db/package.json": manifest("@novogent/db", {
    exports: { ".": "./src/index.ts", "./*": "./src/*.ts" },
  }),
  "packages/db/src/index.ts": `export const createDb = () => ({});\n`,
  "packages/db/src/schema/index.ts": `export * from "./auth";\n`,
  "packages/db/src/schema/auth.ts": AUTH_SCHEMA(),
  "packages/api/package.json": manifest("@novogent/api", {
    exports: { ".": "./src/index.ts", "./*": "./src/*.ts" },
    scripts: { "check-types": "tsc -b" },
    dependencies: { "@novogent/db": "workspace:*" },
  }),
  "packages/api/src/index.ts": `import { os } from "@orpc/server";
export const publicProcedure = os;
export const protectedProcedure = os.use(() => null);
`,
  "packages/api/src/schemas/bots.ts": `export type Bot = { id: string };\n`,
  "packages/api/src/routers/index.ts": `import { publicProcedure } from "../index";
import { botsRouter } from "./bots";

const company = {bots:botsRouter};
export const appRouter = {
  ...company,
  healthCheck: publicProcedure.handler(() => "OK"),
};
`,
  "packages/api/src/routers/bots.ts": `import { protectedProcedure, publicProcedure } from "../index";

function download(kind: string) {
  return protectedProcedure.input(fileSchema).handler(() => kind);
}
const status = () => publicProcedure.handler(() => "ready");
export const botsRouter = {
  image:download("image"),
  audio:download("audio"),
  status:status(),
  /** Every Bot. */
  list: protectedProcedure.handler(() => []),
  settings: { read: publicProcedure.handler(() => ({})) },
};

export const orphanRouter = { lost: publicProcedure.handler(() => null) };
`,
  "packages/api/src/writer.ts": `import { user } from "@novogent/db/schema/auth";
export const addUser = (db: any) => db.insert(user).values({});
`,
  "apps/web/package.json": manifest("web", { dependencies: { "@novogent/api": "workspace:*" } }),
  "apps/web/tsconfig.json": `{
  // comments and trailing commas are allowed here
  "compilerOptions": { "paths": { "@/*": ["./src/*"], }, },
}
`,
  "apps/web/src/utils/orpc.ts": `export const orpc: any = {};\n`,
  "apps/web/src/routes/index.tsx": `import type { Bot } from "@novogent/api/schemas/bots";
import { orpc } from "@/utils/orpc";

export const Page = (bot: Bot) => orpc.bots.list.queryOptions(bot);
`,
  ".agents/README.md": `# Agent procedures

<!-- decision-catalog:start -->

| ID | Decision | Status | Area |
| --- | --- | --- | --- |
| [ADR-002](skills/novogent/decisions/002-not-written-yet.md) | Catalogued before its record | Proposed | [api](skills/novogent/references/api.md) |

<!-- decision-catalog:end -->
`,
  ".agents/skills/novogent/references/data.md": `# Data

## Decisions

- [ADR-001: SQLite storage](../decisions/001-sqlite-storage.md), Accepted
`,
  ".agents/skills/novogent/decisions/001-sqlite-storage.md": `# ADR-001: SQLite storage

> Status: Accepted
> Date: 2026-11-28
`,
};

const root = createWorkspace(FILES);
linkDrizzle(root, "packages/db");
process.env.NOVOGENT_CTX_ROOT = root;

// Loaded after the root is set: paths.ts reads it once, at import.
const { buildIndex } = await import("../src/index/build");
const { findTables, procedureCallSites, tableUsage, findProcedures } =
  await import("../src/query/queries");

afterAll(() => removeWorkspace(root));

const first = await buildIndex();

describe("index build over a fixture workspace", () => {
  it("discovers units from the workspace manifests with their tsconfig paths", () => {
    const { units } = first.index;
    expect(Object.keys(units).sort()).toEqual(["@novogent/api", "@novogent/db", "web"]);
    expect(units.web).toMatchObject({ kind: "app", dir: "apps/web" });
    expect(units.web?.paths).toEqual({ "@/*": ["apps/web/src/*"] });
    expect(units["@novogent/db"]?.dependents).toEqual(["@novogent/api"]);
    expect(units["@novogent/db"]?.schemaEntry).toBe("packages/db/src/schema/index.ts");
  });

  it("resolves imports through tsconfig paths and wildcard export maps", () => {
    const page = first.index.files["apps/web/src/routes/index.tsx"];
    expect(page?.imports.map((entry) => [entry.specifier, entry.resolved])).toEqual([
      ["@novogent/api/schemas/bots", "packages/api/src/schemas/bots.ts"],
      ["@/utils/orpc", "apps/web/src/utils/orpc.ts"],
    ]);
    expect(first.index.files["packages/api/src/writer.ts"]?.imports[0]?.resolved).toBe(
      "packages/db/src/schema/auth.ts",
    );
  });

  it("gives every procedure reachable from appRouter its client path", () => {
    const paths = Object.values(first.index.files)
      .flatMap((record) => record.procedures)
      .map((procedure) => procedure.path ?? `(unmounted ${procedure.router}.${procedure.key})`)
      .sort();
    expect(paths).toEqual([
      "(unmounted orphanRouter.lost)",
      "bots.audio",
      "bots.image",
      "bots.list",
      "bots.settings.read",
      "bots.status",
      "healthCheck",
    ]);
    const [list] = findProcedures(first.index, "bots.list");
    expect(list?.doc).toBe("Every Bot.");
    expect(procedureCallSites(first.index, list!).map((site) => site.file)).toEqual([
      "apps/web/src/routes/index.tsx",
    ]);
  });

  it("reads SQLite tables at runtime with columns, defaults, indexes and foreign keys", () => {
    expect(first.stats.schemaImported).toBe(1);
    const [user] = findTables(first.index, "user");
    expect(user?.fallback).toBeUndefined();
    expect(user?.line).toBe(5);
    expect(user?.columns.map((column) => [column.name, column.type, column.mode])).toEqual([
      ["id", "text", undefined],
      ["email", "text", undefined],
      ["created_at", "integer", "timestamp_ms"],
    ]);
    expect(user?.columns[2]?.default).toBe("sql (unixepoch())");
    expect(user?.indexes).toContainEqual(
      expect.objectContaining({ name: "user_email_unique", unique: true, columns: ["email"] }),
    );
    expect(user?.roles).toContain("referenced");
    const [session] = findTables(first.index, "session");
    expect(session?.foreignKeys).toEqual([
      expect.objectContaining({
        columns: ["user_id"],
        table: "user",
        foreignColumns: ["id"],
        onDelete: "cascade",
      }),
    ]);
    expect(session?.roles).toContain("holds-secrets");
    const usage = tableUsage(first.index, user!);
    expect(usage.writers).toEqual([{ file: "packages/api/src/writer.ts", ops: ["insert"] }]);
    expect(usage.referencedBy.map((key) => key.from)).toEqual(["session"]);
  });

  it("reads decisions from record files and catalog rows with their owning references", () => {
    expect(first.index.adrs).toEqual([
      expect.objectContaining({
        id: "ADR-001",
        title: "SQLite storage",
        status: "Accepted",
        owner: "data",
        references: ["data"],
        file: ".agents/skills/novogent/decisions/001-sqlite-storage.md",
      }),
      expect.objectContaining({ id: "ADR-002", status: "Proposed", owner: "api" }),
    ]);
  });

  it("refreshes incrementally and re-imports a changed schema in a fresh child process", async () => {
    const unchanged = await buildIndex();
    expect(unchanged.stats.parsed).toBe(0);
    expect(unchanged.stats.schemaImported).toBe(0);
    writeFiles(root, {
      "packages/db/src/schema/auth.ts": AUTH_SCHEMA(`\n  image: text("image"),`),
    });
    const changed = await buildIndex();
    expect(changed.stats.parsed).toBe(1);
    expect(changed.stats.schemaImported).toBe(1);
    const [user] = findTables(changed.index, "user");
    expect(user?.columns.map((column) => column.name)).toContain("image");
  });

  it("serves the CLI with --json against the same tree", async () => {
    const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..");
    const { stdout } = await promisify(execFile)(
      process.execPath,
      ["--import", "tsx", "src/cli.ts", "stats", "--json"],
      { cwd: packageDir, env: { ...process.env, NOVOGENT_CTX_ROOT: root } },
    );
    expect(JSON.parse(stdout)).toMatchObject({ units: 3, tables: 2, procedures: 7, mounted: 6 });
  });
});
