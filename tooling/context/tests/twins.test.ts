import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";

import { extractFile } from "../src/index/ast";
import type { ContextIndex, FileRecord } from "../src/index/types";
import { fixture } from "./fixtures/context-index";

// Bodies are read from disk, so the fixture lives in a temporary tree that `readRepoFile` resolves.
const root = mkdtempSync(join(tmpdir(), "ctx-twins-"));
vi.mock("../src/index/paths", async (load) => {
  const actual = await load<typeof import("../src/index/paths")>();
  const { readFileSync } = await import("node:fs");
  return {
    ...actual,
    readRepoFile: (path: string) => readFileSync(join(root, path), "utf8"),
  };
});
const { findTwins } = await import("../src/query/twins");
const { twinsCommand } = await import("../src/commands");

const SOURCES: Record<string, [string, string]> = {
  "packages/a/src/headers.ts": [
    "@novogent/a",
    `export const BOT_HEADER = "x-novogent-bot";
export const PAGE_SIZE = 50;
export const handlerFor = (bot: string) => ({ bot, header: "x-novogent-bot" });
`,
  ],
  "packages/b/src/headers.ts": [
    "@novogent/b",
    `export const BOT_HEADER = "x-novogent-bot";
export const PAGE_SIZE = 50;
export const handlerFor = (id: number) => fetchRemote(id, { retries: 3, backoff: "linear" });
`,
  ],
  "packages/a/src/env.ts": [
    "@novogent/a",
    `const envConfig = { a: 1 };
export const env = defineEnv({ ...envConfig });
`,
  ],
  "packages/b/src/env.ts": [
    "@novogent/b",
    `const envConfig = { b: 2 };
export const env = defineEnv({ ...envConfig });
`,
  ],
  "packages/a/src/other.ts": [
    "@novogent/a",
    `export const BOT_HEADER = "x-novogent-bot";
`,
  ],
};

const files: Record<string, FileRecord> = {};
for (const [path, [unit, content]] of Object.entries(SOURCES)) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
  files[path] = { ...extractFile(path, content), hash: path, unit };
}
const index: ContextIndex = { ...fixture.index, files };

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("findTwins", () => {
  it("groups one name defined near-identically in several units", () => {
    const groups = findTwins(index);
    expect(groups.map((group) => group.name)).toEqual(["BOT_HEADER"]);
    const [header] = groups;
    expect(header?.definitions.map((definition) => relative("packages", definition.file))).toEqual([
      "a/src/headers.ts",
      "a/src/other.ts",
      "b/src/headers.ts",
    ]);
    expect(header?.similarity).toBe(1);
    expect(header?.belowCloneGate).toBe(true);
  });

  it("skips different bodies, numeric tuning constants and bodies over file-local values", () => {
    const names = findTwins(index).map((group) => group.name);
    expect(names).not.toContain("handlerFor");
    expect(names).not.toContain("PAGE_SIZE");
    expect(names).not.toContain("env");
  });

  it("renders a report and an empty result as a finding, not a miss", () => {
    const ctx = { ...fixture, index };
    const found = twinsCommand(ctx);
    expect(found.text).toContain("BOT_HEADER  3 copies");
    const none = twinsCommand(ctx, { similarity: 1 });
    expect(none.ok).toBe(true);
    expect(twinsCommand({ ...fixture, index: { ...index, files: {} } }).text).toContain(
      "no exported name",
    );
  });
});
