import { describe, expect, it } from "vitest";

import {
  adrCommand,
  checkCommand,
  consumersCommand,
  patternCommand,
  recallCommand,
  statsCommand,
  symbolCommand,
  tableCommand,
  unitCommand,
  type CommandContext,
} from "../src/commands";
import { fixture, index, paths, unit } from "./fixtures/context-index";

const ctx: CommandContext = fixture;
const { SCHEMA, CONSUMER, ROUTER } = paths;

describe("command layer", () => {
  it("renders a table with its columns, foreign keys, writers and applicable patterns", () => {
    const result = tableCommand(ctx, "widget");
    expect(result.ok).toBe(true);
    expect(result.text).toContain("# table widget  symbol widget");
    expect(result.text).toContain("integer (timestamp_ms)");
    expect(result.text).toContain("default sql (unixepoch())");
    expect(result.text).toContain("owner_id -> owner.id  on delete cascade");
    expect(result.text).toContain(CONSUMER);
    expect(result.text).toContain("fixture-exemplar");
    expect(Array.isArray(result.data)).toBe(true);
  });

  it("reports a miss instead of throwing, and data stays machine-readable", () => {
    const result = tableCommand(ctx, "no_such_table");
    expect(result.ok).toBe(false);
    expect(result.text).toBe('no table matches "no_such_table"');
    expect(result.data).toEqual([]);
  });

  it("resolves a unit by package name, short name and directory", () => {
    expect(unitCommand(ctx, "@novogent/widgets").data).toBe(unit);
    expect(unitCommand(ctx, "widgets").data).toBe(unit);
    expect(unitCommand(ctx, "packages/widgets").data).toBe(unit);
    expect(unitCommand(ctx, "widgets").text).toContain("widgets.list");
    expect(unitCommand(ctx, "nope").ok).toBe(false);
  });

  it("finds a symbol and fails when nothing is exported under that name", () => {
    const found = symbolCommand(ctx, "widget");
    expect(found.ok).toBe(true);
    expect(found.text).toContain(SCHEMA);
    expect(symbolCommand(ctx, "Widget").ok).toBe(false);
  });

  it("routes consumers by shape: procedure paths, table names, symbols", () => {
    const procedure = consumersCommand(ctx, "widgets.list");
    expect(procedure.ok).toBe(true);
    expect(procedure.text).toContain(`# procedure widgets.list  ${ROUTER}:6`);
    expect(procedure.text).toContain("output: z.array(widgetSchema)");
    expect(consumersCommand(ctx, "widgetsRouter.list").text).toContain("widgets.list");
    expect(consumersCommand(ctx, "widget").text).toContain("# table widget");
    expect(consumersCommand(ctx, "Nothing").ok).toBe(false);
  });

  it("serves a pattern by id, by path, and lists all with no argument", () => {
    expect(patternCommand(ctx, "fixture-exemplar").text).toContain(
      "tooling/context/src/commands.ts",
    );
    expect(patternCommand(ctx, SCHEMA).text).toContain("fixture-exemplar");
    expect(patternCommand(ctx).data).toBe(index.patterns);
    expect(patternCommand(ctx, "packages/db/src/index.ts").ok).toBe(false);
  });

  it("matches a decision by padded id, by words and with its references", () => {
    expect(adrCommand(ctx, "10").text).toContain("ADR-010");
    expect(adrCommand(ctx, "ADR-010").text).toContain("references: data");
    expect(adrCommand(ctx, "widget storage").text).toContain("ADR-010");
    expect(adrCommand(ctx, "999").ok).toBe(false);
  });

  it("says the catalog is empty when there is no decision at all", () => {
    const empty = { ...ctx, index: { ...index, adrs: [] } };
    const result = adrCommand(empty, "anything");
    expect(result.ok).toBe(false);
    expect(result.text).toContain("holds no records yet");
  });

  it("summarises the index from the build stats and the records", () => {
    const result = statsCommand(ctx);
    expect(result.text).toMatch(/^units 1, files 4, tables 1, procedures 1 \(1 mounted\)/);
    expect(result.data).toMatchObject({ units: 1, tables: 1, procedures: 1, patterns: 1 });
  });

  it("always ends the check with a machine-readable count line", () => {
    const result = checkCommand(ctx);
    const lines = result.text.split("\n");
    expect(lines.at(-1)).toMatch(/^\d+ errors, \d+ warnings$/);
    expect(result.ok).toBe((result.data as { errors: string[] }).errors.length === 0);
  });

  it("says so plainly when no memory entry covers the query", () => {
    // The checkout may hold repository-wide (`**`) entries, so the empty branch needs an empty store.
    const result = recallCommand("no/such/path/at/all.ts", { entries: [], issues: [] });
    expect(result.ok).toBe(true);
    expect(result.text).toContain('no memory entries for "no/such/path/at/all.ts"');
    expect(result.data).toEqual([]);
  });
});
