import { describe, expect, it } from "vitest";

import { calleesCommand, callersCommand } from "../src/commands";
import { extractFile } from "../src/index/ast";
import type { ContextIndex, FileRecord } from "../src/index/types";
import { findCallers, type CallEdge } from "../src/query/calls";
import { findConsumers } from "../src/query/queries";

const HELPERS = "packages/demo/src/helpers.ts";
const BARREL = "packages/demo/src/index.ts";
const CONSUMER = "packages/demo/src/consumer.tsx";

const SOURCES: Record<string, string> = {
  [HELPERS]: `
import type { Ticks } from "@novogent/shared";
export const toTicks = (seconds: number): Ticks => normalize(seconds);
const normalize = (value: number) => (value > 0 ? normalize(value - 1) : value);
export function Badge() { return null; }
export class BaseJob {}
`,
  [BARREL]: `export { toTicks, Badge, BaseJob } from "./helpers";`,
  [CONSUMER]: `
import * as helpers from "./helpers";
import { toTicks, Badge, BaseJob } from "./index";
import { z } from "zod";

type Converter = typeof toTicks;

export const schema = z.object({ seconds: z.number() });

export const convert = (seconds: number) => toTicks(seconds) + helpers.toTicks(1);

export const view = () => <Badge />;

export const registry = { handlers: [{ handler: convert }], toTicks };

class RefreshJob extends BaseJob {}

export default RefreshJob;
`,
};

/** Build the index the way a real build would, with import resolution filled in by hand. */
const buildIndex = (): ContextIndex => {
  const resolved: Record<string, string> = {
    "./helpers": HELPERS,
    "./index": BARREL,
  };
  const files: Record<string, FileRecord> = {};
  for (const [path, content] of Object.entries(SOURCES)) {
    const record: FileRecord = { ...extractFile(path, content), hash: path };
    for (const entry of record.imports) entry.resolved = resolved[entry.specifier];
    for (const entry of record.exports) if (entry.from) entry.resolvedFrom = resolved[entry.from];
    files[path] = record;
  }
  return {
    version: 1,
    builtAt: "2026-11-28T00:00:00.000Z",
    units: {},
    files,
    tables: [],
    patterns: [],
    adrs: [],
    references: [],
  };
};

const ctx = {
  index: buildIndex(),
  stats: {
    files: 3,
    parsed: 3,
    schemaEntries: 0,
    schemaImported: 0,
    durationMs: 1,
  },
};

const edgesOf = (data: unknown, key: "callers" | "callees"): CallEdge[] =>
  (data as Record<typeof key, CallEdge[]>[]).flatMap((entry) => entry[key]);

describe("call graph", () => {
  it("records value uses per top-level declaration and skips type positions", () => {
    const calls = ctx.index.files[CONSUMER]?.calls ?? [];
    expect(calls).toContainEqual(
      expect.objectContaining({ from: "convert", to: "toTicks", kind: "call" }),
    );
    expect(calls).toContainEqual(
      expect.objectContaining({
        from: "convert",
        to: "helpers",
        member: "toTicks",
        kind: "call",
      }),
    );
    expect(calls).toContainEqual(
      expect.objectContaining({ from: "view", to: "Badge", kind: "jsx" }),
    );
    expect(calls).toContainEqual(
      expect.objectContaining({ from: "registry", to: "convert", kind: "ref" }),
    );
    expect(calls).toContainEqual(expect.objectContaining({ from: "RefreshJob", to: "BaseJob" }));
    expect(calls).toContainEqual(expect.objectContaining({ from: "default", to: "RefreshJob" }));
    // `type Converter = typeof toTicks` is a type use, not a caller.
    expect(calls.some((call) => call.from === "Converter")).toBe(false);
  });

  it("drops self-recursion and keeps calls to unexported helpers", () => {
    const calls = ctx.index.files[HELPERS]?.calls ?? [];
    expect(calls).toEqual([expect.objectContaining({ from: "toTicks", to: "normalize" })]);
  });

  it("resolves callers through barrels and namespace imports to the declaring file", () => {
    const result = callersCommand(ctx, "toTicks");
    expect(result.ok).toBe(true);
    const callers = edgesOf(result.data, "callers");
    expect(callers.map((edge) => `${edge.caller.name}:${edge.written}:${edge.kind}`)).toEqual([
      "convert:toTicks:call",
      "convert:helpers.toTicks:call",
      "registry:toTicks:ref",
    ]);
    expect(result.text).toContain(`# callers of toTicks  ${HELPERS}:3`);
    expect(result.text).toContain("as helpers.toTicks");
  });

  it("addresses an unexported declaration by path#name", () => {
    const callers = edgesOf(callersCommand(ctx, `${HELPERS}#normalize`).data, "callers");
    expect(callers.map((edge) => edge.caller.name)).toEqual(["toTicks"]);
  });

  it("lists callees with workspace definitions and package specifiers", () => {
    const result = calleesCommand(ctx, "schema");
    const callees = edgesOf(result.data, "callees");
    expect(callees).toEqual([
      expect.objectContaining({ written: "z.object", external: "zod" }),
      expect.objectContaining({ written: "z.number", external: "zod" }),
    ]);
    expect(result.text).toContain("zod  (package)");

    const convert = edgesOf(calleesCommand(ctx, "convert").data, "callees");
    expect(convert.map((edge) => edge.callee)).toEqual([
      { file: HELPERS, name: "toTicks" },
      { file: HELPERS, name: "toTicks" },
    ]);
  });

  it("reports a miss for an unknown name or file", () => {
    expect(callersCommand(ctx, "Nothing").ok).toBe(false);
    expect(callersCommand(ctx, "no/such/file.ts#x").ok).toBe(false);
  });
});

describe("invoked members", () => {
  const CONTEXT = "packages/demo/src/hub.ts";
  const JOB = "packages/demo/src/job.ts";
  const sources: Record<string, string> = {
    [CONTEXT]: `export class HermesHub { static fromEnv() { return new HermesHub(); } static fromInstall() { return new HermesHub(); } }`,
    [JOB]: `
import { HermesHub } from "./hub";
export const run = async () => { const hub = HermesHub.fromEnv(); try {} finally { hub.close(); } };
export const admin = () => HermesHub.fromInstall();
export const kinds = [HermesHub];
`,
  };
  const files: Record<string, FileRecord> = {};
  for (const [path, content] of Object.entries(sources)) {
    const record: FileRecord = { ...extractFile(path, content), hash: path };
    for (const entry of record.imports) if (entry.specifier === "./hub") entry.resolved = CONTEXT;
    files[path] = record;
  }
  const local = { ...ctx, index: { ...ctx.index, files } };

  it("records the invoked member and keeps plain reads as uses of the holder", () => {
    const calls = files[JOB]?.calls ?? [];
    expect(calls).toContainEqual(
      expect.objectContaining({
        from: "run",
        to: "HermesHub",
        property: "fromEnv",
        kind: "call",
      }),
    );
    expect(calls).toContainEqual(
      expect.objectContaining({
        from: "kinds",
        to: "HermesHub",
        kind: "ref",
      }),
    );
    expect(calls.find((call) => call.from === "kinds")?.property).toBe(undefined);
  });

  it("narrows callers to one member by Name.member or a bare member name", () => {
    for (const target of ["HermesHub.fromEnv", "fromEnv"]) {
      const result = callersCommand(local, target);
      expect(result.ok).toBe(true);
      expect(edgesOf(result.data, "callers").map((edge) => edge.caller.name)).toEqual(["run"]);
      expect(result.text).toContain("# callers of HermesHub.fromEnv");
    }
    expect(
      edgesOf(callersCommand(local, "HermesHub").data, "callers").map((edge) => edge.written),
    ).toEqual(["HermesHub.fromEnv", "HermesHub.fromInstall", "HermesHub"]);
  });

  it("does not follow a method called on a local value", () => {
    expect(callersCommand(local, "close").ok).toBe(false);
  });
});

describe("dynamic, namespace and type-only imports", () => {
  const PAGE = "packages/demo/src/page.tsx";
  const LOADER = "packages/demo/src/loader.ts";
  const SCHEMA = "packages/demo/src/schema.ts";
  const READER = "packages/demo/src/reader.ts";
  const TYPES = "packages/demo/src/types-only.ts";
  const LAZY = "packages/demo/src/lazy.ts";
  const sources: Record<string, string> = {
    [PAGE]: `export default function Page() { return null; }`,
    [LOADER]: `export const loadPage = () => import("./page");`,
    [SCHEMA]: `export const widget = {}; export type Widget = {};`,
    [READER]: `import * as schema from "./schema"; export const read = () => schema.widget;`,
    [TYPES]: `import { type Widget, widget } from "./schema"; export type W = Widget; export const x = 1;`,
    [LAZY]: `export const lazy = async () => { const { widget } = await import("./schema"); return widget; };`,
  };
  const resolved: Record<string, string> = {
    "./page": PAGE,
    "./schema": SCHEMA,
  };
  const files: Record<string, FileRecord> = {};
  for (const [path, content] of Object.entries(sources)) {
    const record: FileRecord = { ...extractFile(path, content), hash: path };
    for (const entry of record.imports) entry.resolved = resolved[entry.specifier];
    files[path] = record;
  }
  const local = { ...ctx, index: { ...ctx.index, files } };

  it("counts a dynamic import as a possible consumer and caller of the module", () => {
    const consumers = findConsumers(local.index, {
      file: PAGE,
      name: "default",
    });
    expect(consumers).toEqual([
      expect.objectContaining({ file: LOADER, typeOnly: false, dynamic: true }),
    ]);
    const callers = findCallers(local.index, { file: PAGE, name: "default" });
    expect(callers.map((edge) => `${edge.caller.name}:${edge.written}`)).toEqual([
      'loadPage:import("./page")',
    ]);
  });

  it("counts a namespace import that reads the member as a runtime consumer", () => {
    const consumers = findConsumers(local.index, {
      file: SCHEMA,
      name: "widget",
    });
    expect(consumers.map((c) => [c.file, c.typeOnly])).toEqual([
      [LAZY, false],
      [READER, false],
      [TYPES, false],
    ]);
  });

  it("narrows a destructured dynamic import to the exports it names", () => {
    const callers = findCallers(local.index, { file: SCHEMA, name: "widget" });
    expect(callers.map((edge) => `${edge.caller.name}:${edge.written}`)).toContain(
      'lazy:import("./schema").widget',
    );
    const typeConsumers = findConsumers(local.index, {
      file: SCHEMA,
      name: "Widget",
    });
    expect(typeConsumers.some((c) => c.file === LAZY)).toBe(false);
  });

  it("keeps an inline `type` specifier type-only", () => {
    const consumers = findConsumers(local.index, {
      file: SCHEMA,
      name: "Widget",
    });
    expect(consumers.find((c) => c.file === TYPES)?.typeOnly).toBe(true);
  });
});
