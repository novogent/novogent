import { afterAll, describe, expect, it } from "vitest";

import { createWorkspace, linkDrizzle, manifest, removeWorkspace } from "./helpers/workspace";

const root = createWorkspace({
  "packages/db/package.json": manifest("@novogent/db"),
  "packages/db/src/schema/index.ts": `import { integer, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";

export const forecast = sqliteTable(
  "forecast_fixture",
  {
    id: text("id").primaryKey(),
    botId: text("bot_id").notNull(),
    day: integer("day"),
    settings: text("settings", { mode: "json" }),
    apiKey: text("api_key"),
  },
  (table) => [unique("forecast_fixture_bot_day_unique").on(table.botId, table.day)],
);
export const notATable = { name: "forecast" };
`,
});
linkDrizzle(root, "packages/db");
process.env.NOVOGENT_CTX_ROOT = root;

const { loadRuntimeTables } = await import("../src/index/schema");

afterAll(() => removeWorkspace(root));

describe("runtime schema loading", () => {
  it("settles a failing entry on its own beside the entry that loads", async () => {
    const good = "packages/db/src/schema/index.ts";
    const missing = "packages/db/src/schema/missing.ts";
    const results = await loadRuntimeTables([
      { dir: "packages/db", entry: missing },
      { dir: "packages/db", entry: good },
    ]);
    expect(results.get(missing)).toHaveProperty("error");
    const loaded = results.get(good);
    if (!loaded || "error" in loaded) throw new Error("schema did not load");
    expect(loaded.tables.map((table) => table.symbol)).toEqual(["forecast"]);
    const [table] = loaded.tables;
    expect(table?.columns.map((column) => [column.name, column.mode, column.role])).toEqual([
      ["id", undefined, "id"],
      ["bot_id", undefined, "reference"],
      ["day", undefined, undefined],
      ["settings", "json", "json"],
      ["api_key", undefined, "secret"],
    ]);
    expect(table?.indexes).toEqual([
      {
        name: "forecast_fixture_bot_day_unique",
        unique: true,
        columns: ["bot_id", "day"],
        partial: false,
      },
    ]);
  });
});
