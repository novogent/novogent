import assert from "node:assert/strict";
import { test } from "node:test";

import { type RepairKey, repairTitle, repairWaits } from "./repair-words.ts";

const say = (key: RepairKey, values: Record<string, string | number> = {}) =>
  `${key.split(".").at(-1)} ${Object.values(values).join("|")}`;
const join = (names: string[]) => names.join(", ");

test("a repair names its connection as a person does, and the first routines that wait", () => {
  assert.equal(
    repairTitle({ kind: "connection", cause: "signIn", name: "my-shop" }, say),
    "signIn My shop",
  );
  assert.equal(
    repairTitle({ kind: "app", cause: "signIn", name: "googlecalendar" }, say),
    "signIn Google Calendar",
  );
  assert.equal(repairWaits(["Brief", "Follow-ups"], say, join), "waits Brief, Follow-ups");
  assert.equal(repairWaits(["a", "b", "c", "d", "e"], say, join), "waitsMore a, b, c|2");
});

test("a repair nothing waits for says nothing of routines", () => {
  assert.equal(repairWaits([], say, join), "");
});
