import assert from "node:assert/strict";
import { test } from "node:test";

import { ROUTINE_SUBJECTS, routineHue, routineMark, type RoutineSubject } from "./mark.ts";

const words = {
  ...(Object.fromEntries(ROUTINE_SUBJECTS.map((each) => [each, []])) as unknown as Record<
    RoutineSubject,
    string[]
  >),
  news: ["news", "bulten"],
  figures: ["satis"],
  review: ["rapor"],
};
const at = (hour: number) => new Date(2026, 11, 21, hour, 5).getTime();

test("a routine's mark is the subject its name says, whatever its case, accents and endings", () => {
  assert.equal(routineMark("Finlandiya Sabah BÜLTENİ", at(8), words), "news");
  assert.equal(routineMark("Haftalık satış raporu", at(8), words), "figures");
});

test("a name that says no subject takes the part of the day, and no time the clock", () => {
  assert.deepEqual(
    [3, 8, 13, 18, 23].map((hour) => routineMark("Renews nothing", at(hour), words)),
    ["night", "morning", "day", "evening", "night"],
  );
  assert.equal(routineMark("Nöbet", null, words), "clock");
});

test("a routine keeps one colour, never the red of a failed run", () => {
  assert.equal(routineHue("Depo nöbeti"), routineHue(" Depo nöbeti "));
  for (let i = 0; i < 200; i++) assert.ok(routineHue(`Routine ${i}`) <= 7);
});
