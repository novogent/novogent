import { describe, expect, it } from "vitest";

import {
  parseMemory,
  recallMemories,
  removalIssues,
  renderMemory,
  reviewDue,
  type MemoryEntry,
} from "../src/memory/store";

const entry = (overrides: Partial<MemoryEntry>): MemoryEntry => ({
  id: "x",
  type: "trap",
  scope: ["packages/db/**"],
  created: "2026-09-22",
  verified: "2026-09-22",
  links: [],
  tags: [],
  title: "X",
  body: "# X",
  file: "docs/memory/x.md",
  ...overrides,
});

describe("memory entries", () => {
  it("renders an entry the parser accepts", () => {
    const content = renderMemory(
      {
        id: "example-timestamp-trap",
        type: "trap",
        scope: ["packages/db/**"],
        title: "timestamp_ms columns read back as Date",
        fact: "integer columns in timestamp_ms mode arrive as Date objects, not numbers.",
        why: "Drizzle maps the mode on read; a raw sql selection skips that mapping.",
        apply: "Map raw selections with .mapWith() or select the column through the table.",
        tags: ["drizzle"],
      },
      "2026-09-22",
    );
    const parsed = parseMemory("docs/memory/example-timestamp-trap.md", content);
    expect(parsed.issues).toEqual([]);
    expect(parsed.entry).toMatchObject({
      id: "example-timestamp-trap",
      type: "trap",
      title: "timestamp_ms columns read back as Date",
      tags: ["drizzle"],
    });
  });

  it("reports every structural defect instead of the first", () => {
    const content = `---\nid: Bad_Slug\ntype: rumor\nscope: []\ncreated: yesterday\n---\n\nno title here\n`;
    const { issues } = parseMemory("docs/memory/other.md", content);
    const messages = issues.map((issue) => issue.message);
    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringContaining("kebab-case"),
        expect.stringContaining("must equal the filename"),
        expect.stringContaining("type must be one of"),
        expect.stringContaining("scope needs"),
        expect.stringContaining("created must be"),
        expect.stringContaining("# Title"),
        expect.stringContaining("**Why:**"),
      ]),
    );
  });

  it("refuses a status field and an unlinked decision or env entry", () => {
    const content = `---\nid: dev-profile\ntype: env\nscope:\n  - packages/db/**\nstatus: active\ncreated: 2026-09-22\nverified: 2026-09-22\nlinks: []\n---\n\n# Dev profile\n\nFact.\n\n**Why:** w\n\n**Apply:** a\n`;
    const messages = parseMemory("docs/memory/dev-profile.md", content).issues.map(
      (issue) => issue.message,
    );
    expect(messages).toEqual([
      expect.stringContaining("status is not part of the contract"),
      expect.stringContaining("env entry needs links"),
    ]);
  });

  it("asks for a review once verification is older than the window", () => {
    const verified = entry({ verified: "2026-09-01" });
    expect(reviewDue(verified, "2026-10-01")).toBeUndefined();
    expect(reviewDue(verified, "2026-10-02")).toBe(31);
  });

  it("refuses a removal while a file links the entry or a target is missing", () => {
    const pathExists = (path: string) => path === ".agents/skills/novogent/references/data.md";
    expect(
      removalIssues({
        id: "x",
        to: [".agents/skills/novogent/references/data.md"],
        references: [],
        pathExists,
      }),
    ).toEqual([]);
    expect(
      removalIssues({
        id: "x",
        to: ["docs/memory/y.md", "nowhere.md"],
        references: [".agents/skills/novogent/references/verification/diagnosis.md"],
        pathExists,
      }),
    ).toEqual([
      expect.stringContaining("is a memory entry"),
      expect.stringContaining("target does not exist: nowhere.md"),
      expect.stringContaining("diagnosis.md links docs/memory/x.md"),
    ]);
  });

  it("recalls by scope glob, package name and topic words", () => {
    const entries = [
      entry({
        id: "db-trap",
        scope: ["packages/db/**"],
        title: "Drizzle empty set",
        tags: ["drizzle"],
      }),
      entry({
        id: "ui-trap",
        scope: ["packages/ui/src/**"],
        title: "Sheet overflow",
      }),
      entry({
        id: "pkg",
        scope: ["@novogent/hermes"],
        title: "Gateway idles out",
        tags: ["gateway"],
      }),
    ];
    expect(recallMemories(entries, "packages/db/src/x.ts").map((e) => e.id)).toEqual(["db-trap"]);
    expect(recallMemories(entries, "@novogent/hermes").map((e) => e.id)).toEqual(["pkg"]);
    expect(recallMemories(entries, "gateway").map((e) => e.id)).toEqual(["pkg"]);
    expect(recallMemories(entries, "drizzle empty").map((e) => e.id)).toEqual(["db-trap"]);
    expect(recallMemories(entries, "nothing-here")).toEqual([]);
  });

  it("recalls entries for a directory the scope reaches into, on whole segments", () => {
    const entries = [
      entry({ id: "db-trap", scope: ["packages/db/**"] }),
      entry({ id: "routes", scope: ["apps/*/src/routes/**"] }),
      entry({ id: "exact", scope: ["packages/db"] }),
    ];
    const ids = (query: string) => recallMemories(entries, query).map((e) => e.id);
    expect(ids("packages/db")).toEqual(["db-trap", "exact"]);
    expect(ids("packages/db/")).toEqual(["db-trap", "exact"]);
    expect(ids("apps/web")).toEqual(["routes"]);
    expect(ids("apps/web/src/main.tsx")).toEqual([]);
    expect(ids("packages/db-utils/src/x.ts")).toEqual([]);
  });

  it("maps package names to directories in both scopes and queries", () => {
    const entries = [
      entry({ id: "path-scoped", scope: ["packages/hermes/**"] }),
      entry({ id: "name-scoped", scope: ["@novogent/hermes"] }),
    ];
    const packageDir = (name: string) =>
      name === "@novogent/hermes" ? "packages/hermes" : undefined;
    expect(recallMemories(entries, "@novogent/hermes", packageDir).map((e) => e.id)).toEqual([
      "name-scoped",
      "path-scoped",
    ]);
    expect(
      recallMemories(entries, "packages/hermes/src/hub.ts", packageDir).map((e) => e.id),
    ).toEqual(["name-scoped", "path-scoped"]);
  });
});
