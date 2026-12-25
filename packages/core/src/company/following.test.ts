import assert from "node:assert/strict";
import { test } from "node:test";

import type { Matter } from "@novogent/api/schemas/following";

import { endMatter, pauseMatter, resumeMatter } from "./following.ts";

const routine = (status: "on" | "paused" | "done"): Matter["routines"][number] => ({
  id: "r1",
  name: "Look at the delivery",
  review: null,
  status,
  running: false,
  nextRunAt: null,
  looksAt: "page",
  failing: false,
  looks: null,
});
const matter = (over: Partial<Matter>): Matter => ({
  key: "card:t_1",
  title: "Sofa delivery",
  latest: null,
  at: 1,
  cards: [{ id: "t_1", title: "Sofa delivery", status: "ready", until: null }],
  routines: [routine("on")],
  waits: [],
  over: null,
  taskGone: false,
  ...over,
});

test("a pause stops the routine and the task together, and its undo starts both again", () => {
  const running = matter({});
  assert.deepEqual(pauseMatter(running), {
    steps: [
      { kind: "routine", id: "r1", on: false },
      { kind: "card", id: "t_1", to: "scheduled" },
    ],
    undo: [
      { kind: "routine", id: "r1", on: true },
      { kind: "card", id: "t_1", to: "ready" },
    ],
  });
  assert.equal(resumeMatter(running), null);
  const paused = matter({
    cards: [{ id: "t_1", title: "Sofa delivery", status: "scheduled", until: null }],
    routines: [routine("paused")],
  });
  assert.equal(pauseMatter(paused), null);
  assert.equal(resumeMatter(paused)?.steps.length, 2);
});

test("an end that deletes a routine cannot be taken back, and one of a task alone can", () => {
  assert.equal(endMatter(matter({}))?.undo, null);
  assert.deepEqual(endMatter(matter({ routines: [] }))?.undo, [
    { kind: "card", id: "t_1", to: "ready" },
  ]);
  assert.equal(endMatter(matter({ cards: [], routines: [] })), null);
});
