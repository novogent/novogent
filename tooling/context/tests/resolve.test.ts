import { describe, expect, it } from "vitest";

import { createExportResolver, createLocalResolver, schemaEntryCurrent } from "../src/index/build";
import { globToRegExp } from "../src/index/paths";
import type { FileRecord } from "../src/index/types";
import { file } from "./fixtures/context-index";

describe("export resolution", () => {
  const files: Record<string, FileRecord> = {
    "p/src/schema/widget.ts": file("p/src/schema/widget.ts", {
      exports: [{ name: "widget", kind: "const", line: 1, endLine: 3 }],
      tableDeclarations: [{ symbol: "widget", name: "widget", line: 1 }],
    }),
    "p/src/schema/index.ts": file("p/src/schema/index.ts", {
      exports: [
        {
          name: "*",
          kind: "star",
          line: 1,
          endLine: 1,
          from: "./widget",
          resolvedFrom: "p/src/schema/widget.ts",
        },
        {
          name: "widgetTable",
          kind: "reexport",
          line: 2,
          endLine: 2,
          from: "./widget",
          source: "widget",
          resolvedFrom: "p/src/schema/widget.ts",
        },
      ],
    }),
    "q/src/mutations.ts": file("q/src/mutations.ts", {
      imports: [
        {
          specifier: "@novogent/p/schema",
          names: [{ imported: "widget", local: "widgetRow" }],
          typeOnly: false,
          resolved: "p/src/schema/index.ts",
        },
      ],
      writes: [{ local: "widgetRow", op: "insert", line: 9 }],
    }),
  };
  const resolveExport = createExportResolver(files);
  const resolveLocal = createLocalResolver(files, resolveExport);

  it("follows star and aliased re-exports to the declaring file", () => {
    expect(resolveExport("p/src/schema/index.ts", "widget")).toEqual({
      file: "p/src/schema/widget.ts",
      name: "widget",
    });
    expect(resolveExport("p/src/schema/index.ts", "widgetTable")).toEqual({
      file: "p/src/schema/widget.ts",
      name: "widget",
    });
    expect(resolveExport("p/src/schema/index.ts", "missing")).toBeUndefined();
  });

  it("maps a local alias through its import to the definition", () => {
    expect(resolveLocal("q/src/mutations.ts", "widgetRow")).toEqual({
      file: "p/src/schema/widget.ts",
      name: "widget",
    });
    expect(resolveLocal("q/src/mutations.ts", "unknown")).toBeUndefined();
  });
});

describe("globToRegExp", () => {
  it("matches segments and directory wildcards", () => {
    expect(globToRegExp("packages/*/src/schema/**").test("packages/db/src/schema/auth.ts")).toBe(
      true,
    );
    expect(globToRegExp("packages/*/src/schema/**").test("packages/db/src/migrations/x.ts")).toBe(
      false,
    );
    expect(globToRegExp("packages/db/**").test("packages/db/src/a/b.ts")).toBe(true);
    expect(globToRegExp("**/bots.ts").test("packages/api/src/routers/bots.ts")).toBe(true);
    expect(globToRegExp("turbo.json").test("turbo.json")).toBe(true);
  });
});

describe("schema cache", () => {
  const skipped = {
    inputHash: "a",
    error: "runtime import skipped",
    skipped: true,
  };

  it("imports again after a --skip-schema placeholder once schema loading is back on", () => {
    expect(schemaEntryCurrent(skipped, "a", false)).toBe(false);
    expect(schemaEntryCurrent(skipped, "a", true)).toBe(true);
  });

  it("reuses an imported entry until its inputs change", () => {
    const imported = { inputHash: "a", tables: [] };
    expect(schemaEntryCurrent(imported, "a", false)).toBe(true);
    expect(schemaEntryCurrent(imported, "b", false)).toBe(false);
    expect(schemaEntryCurrent(undefined, "a", false)).toBe(false);
  });
});

describe("export resolution through imported locals", () => {
  it("follows `export { local }` when the local is an import", () => {
    const files = {
      "a/index.ts": file("a/index.ts", {
        imports: [
          {
            specifier: "./bots",
            names: [{ imported: "botsRouter", local: "botsRouter" }],
            typeOnly: false,
            resolved: "a/bots.ts",
          },
          {
            specifier: "./all",
            names: [],
            namespace: "all",
            typeOnly: false,
            resolved: "a/all.ts",
          },
        ],
        exports: [
          {
            name: "botsRouter",
            kind: "reexport",
            line: 2,
            endLine: 2,
            source: "botsRouter",
          },
          {
            name: "chat",
            kind: "reexport",
            line: 3,
            endLine: 3,
            source: "botsRouter",
          },
          {
            name: "everything",
            kind: "reexport",
            line: 4,
            endLine: 4,
            source: "all",
          },
        ],
      }),
      "a/bots.ts": file("a/bots.ts", {
        exports: [{ name: "botsRouter", kind: "const", line: 1, endLine: 9 }],
      }),
    };
    const resolve = createExportResolver(files);
    expect(resolve("a/index.ts", "botsRouter")).toEqual({
      file: "a/bots.ts",
      name: "botsRouter",
    });
    expect(resolve("a/index.ts", "chat")).toEqual({
      file: "a/bots.ts",
      name: "botsRouter",
    });
    expect(resolve("a/index.ts", "everything")).toEqual({
      file: "a/all.ts",
      name: "*",
    });
  });
});
