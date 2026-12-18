import assert from "node:assert/strict";
import { test } from "node:test";

import type { Step } from "../chat.ts";
import type { TimelineEntry, TurnGroup } from "./timeline.ts";
import { workingOn } from "./working.ts";

const step = (tool: string, more: Partial<Step> = {}): Step => ({
  id: `${tool}-${Math.random()}`,
  tool,
  at: 0,
  status: "done",
  ...more,
});
const work = (steps: Step[]): TurnGroup => ({
  kind: "work",
  id: "w",
  steps,
  reasoning: "",
  live: false,
  images: [],
});
const turn = (id: string, groups: TurnGroup[]): TimelineEntry => ({
  kind: "turn",
  id,
  live: false,
  groups,
  plan: null,
  links: [],
  status: null,
  startedAt: null,
  endedAt: null,
});
const edit = (path: string) =>
  step("patch", { changes: { files: [{ path, added: 1, removed: 0 }], more: false } });

test("the newest page and files come first, each file once", () => {
  const entries = [
    turn("t1", [work([step("browser_navigate", { args: { url: "https://old.example/" } })])]),
    turn("t2", [
      work([
        edit("notes/plan.md"),
        step("browser_navigate", { args: { url: "https://new.example/a" } }),
      ]),
      {
        kind: "text",
        id: "x",
        text: "Here.",
        rowId: null,
        streaming: false,
        files: [{ kind: "file", name: "q.csv", path: "/w/q.csv", size: 3, folderPath: "q.csv" }],
      },
      work([edit("notes/plan.md")]),
    ]),
  ];
  const { page, files } = workingOn(entries);
  assert.equal(page, "https://new.example/a");
  assert.deepEqual(
    files.map((file) => [file.name, file.folderPath, file.changed]),
    [
      ["plan.md", "notes/plan.md", true],
      ["q.csv", "q.csv", false],
    ],
  );
});

test("a page that is not a web address and a file outside the folder do not open", () => {
  const { page, files } = workingOn([
    turn("t", [
      work([
        edit("/etc/hosts"),
        step("browser_navigate", { args: { url: "javascript:alert(1)" } }),
      ]),
    ]),
  ]);
  assert.equal(page, null);
  assert.deepEqual(files[0]?.folderPath, null);
});
