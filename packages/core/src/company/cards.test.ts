import assert from "node:assert/strict";
import { test } from "node:test";

import { deadlineState, postponeChoices } from "./cards.ts";

test("a card is postponed to an hour on, this evening, tomorrow and next Monday morning", () => {
  // A Wednesday at 10:30 local time.
  const now = new Date(2026, 11, 2, 10, 30).getTime();
  const choices = postponeChoices(now);
  assert.deepEqual(
    choices.map((each) => each.choice),
    ["hour", "evening", "tomorrow", "nextWeek"],
  );
  const at = (choice: string) => new Date(choices.find((each) => each.choice === choice)!.until);
  assert.equal(at("hour").getTime() - now, 3_600_000);
  assert.deepEqual([at("evening").getDate(), at("evening").getHours()], [2, 18]);
  assert.deepEqual([at("tomorrow").getDate(), at("tomorrow").getHours()], [3, 9]);
  assert.deepEqual([at("nextWeek").getDay(), at("nextWeek").getDate()], [1, 7]);
  assert.deepEqual(
    postponeChoices(now, now + 2 * 3_600_000).map((each) => each.choice),
    ["hour"],
    "nothing past the moment it closes",
  );
  assert.equal(postponeChoices(now, now - 1).length, 4, "what is overdue can still wait");
});

test("late in the day there is no evening left, and a Monday's next week is a week on", () => {
  const monday = new Date(2026, 11, 7, 17, 30).getTime();
  const choices = postponeChoices(monday);
  assert.ok(!choices.some((each) => each.choice === "evening"));
  const next = new Date(choices.find((each) => each.choice === "nextWeek")!.until);
  assert.deepEqual([next.getDay(), next.getDate(), next.getHours()], [1, 14, 9]);
});

test("a deadline is overdue once passed and soon within a day", () => {
  assert.equal(deadlineState(1_000, 2_000), "overdue");
  assert.equal(deadlineState(2_000 + 3_600_000, 2_000), "soon");
  assert.equal(deadlineState(2_000 + 3 * 86_400_000, 2_000), "later");
});
