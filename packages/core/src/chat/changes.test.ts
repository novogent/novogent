import assert from "node:assert/strict";
import { test } from "node:test";

import type { Step } from "../chat.ts";
import { changedFileName, mayChangeFiles, replyCheckpoints, turnChanges } from "./changes.ts";
import type { TimelineEntry, TurnGroup } from "./timeline.ts";

const step = (id: string, changes?: Step["changes"]): Step => ({
  id,
  tool: "patch",
  at: 0,
  status: "done",
  ...(changes ? { changes } : {}),
});
const work = (id: string, steps: Step[]): TurnGroup => ({
  kind: "work",
  id,
  steps,
  reasoning: "",
  live: false,
  images: [],
});

test("a changed file reads by its folder in the Bot's or the company's folder, or its whole one", () => {
  const home = "/srv/data/workspace/bots/b~0a1b";
  assert.deepEqual(changedFileName(`${home}/plan.md`), { name: "plan.md", folder: "" });
  assert.deepEqual(changedFileName(`${home}/site/a.css`), { name: "a.css", folder: "site" });
  assert.deepEqual(changedFileName("/home/x/Novogent/reports/q1/a.md"), {
    name: "a.md",
    folder: "reports/q1",
  });
  assert.deepEqual(changedFileName("/etc/app/a.conf"), { name: "a.conf", folder: "/etc/app" });
});

test("a turn's edits add up per file, in the order the turn first touched them", () => {
  const groups = [
    work("w1", [
      step("s1", { files: [{ path: "a.md", added: 2, removed: 1 }], more: false }),
      step("s2"),
    ]),
    { kind: "text", id: "t1", text: "Done one.", rowId: null, streaming: false } as const,
    work("w2", [
      step("s3", {
        files: [
          { path: "b.ts", added: 5, removed: 0 },
          { path: "a.md", added: 1, removed: 3 },
        ],
        more: true,
      }),
    ]),
  ];
  assert.deepEqual(turnChanges(groups), {
    files: [
      { path: "a.md", added: 3, removed: 4 },
      { path: "b.ts", added: 5, removed: 0 },
    ],
    more: true,
  });
});

test("a turn that changed no file has no change card", () => {
  assert.equal(turnChanges([work("w1", [step("s1")])]), null);
});

const reply = (id: string, startedAt: number, endedAt: number | null): TimelineEntry => ({
  kind: "turn",
  id,
  live: endedAt === null,
  groups: [],
  plan: null,
  links: [],
  status: null,
  startedAt,
  endedAt,
});
const said = (id: string, at: number): TimelineEntry => ({
  kind: "user",
  id,
  text: "",
  at,
  rowId: null,
  attachments: [],
});

test("a reply's changes go back to the first snapshot taken after the message before it", () => {
  const entries = [
    said("m1", 10_400),
    reply("r1", 11_000, 20_000),
    said("m2", 30_000),
    reply("r2", 30_500, 40_000),
    said("m3", 50_000),
    reply("r3", 50_200, null),
  ];
  const map = replyCheckpoints(entries, [
    // Newest first, as Hermes lists them; stamped to the second.
    { id: "c4", at: 50_000, beforeRestore: false },
    { id: "c3", at: 45_000, beforeRestore: true },
    { id: "c2", at: 31_000, beforeRestore: false },
    { id: "c1", at: 10_000, beforeRestore: false },
    { id: "c0", at: 5_000, beforeRestore: false },
  ]);
  // c1 reads before m1 only by its stamp's rounding; c0 belongs to a reply not loaded.
  assert.equal(map.get("r1")?.id, "c1");
  assert.equal(map.get("r2")?.id, "c2");
  // A reply still running has none yet, and a snapshot taken before a restore belongs to no reply.
  assert.equal(map.has("r3"), false);
  assert.equal(
    [...map.values()].some((checkpoint) => checkpoint.id === "c3"),
    false,
  );
});

test("a reply read back without changes may still have changed files through the tools it ran", () => {
  const read = { ...step("s1"), tool: "read_file" };
  assert.equal(mayChangeFiles([work("w1", [step("s2")])]), true);
  assert.equal(mayChangeFiles([work("w1", [{ ...step("s3"), tool: "terminal" }])]), true);
  assert.equal(mayChangeFiles([work("w1", [read])]), false);
});
