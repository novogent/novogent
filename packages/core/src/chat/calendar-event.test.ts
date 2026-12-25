import assert from "node:assert/strict";
import { test } from "node:test";

import { setReaderZone } from "../reader-clock.ts";
import { calendarFile, eventReminder, eventText, eventWhen, readEvent } from "./calendar-event.ts";

const NOW = Date.UTC(2026, 11, 20, 9, 0);
const read = (fields: Record<string, string>) =>
  readEvent(fields.title ?? null, (key) => fields[key] ?? null);
function event(fields: Record<string, string>) {
  const made = read({ title: "Dentist", ...fields });
  assert.ok(typeof made !== "string", String(made));
  return made;
}

test("a time with an offset is one instant, read on the person's own clock", () => {
  setReaderZone("Europe/Berlin");
  const dentist = event({ start: "2026-12-31T15:00+03:00", place: "Main St 4", remind: "30" });
  assert.deepEqual(dentist.when, {
    allDay: false,
    start: Date.UTC(2026, 11, 31, 12),
    end: Date.UTC(2026, 11, 31, 13),
  });
  assert.equal(eventText(dentist), "Dentist: 2026-12-31 13:00 – 2026-12-31 14:00\nMain St 4");
  assert.match(eventWhen(dentist, "en-GB", NOW), /31 December.*13:00.*14:00/);
  assert.equal(eventReminder(dentist, "en-GB"), "12:30");
});

test("a line that names no real time says what is wrong with it", () => {
  const problem = (fields: Record<string, string>) => String(read({ title: "Dentist", ...fields }));
  assert.match(problem({ start: "2026-12-31T15:00" }), /offset/);
  assert.match(problem({ start: "2026-02-30" }), /is a day such as/);
  assert.match(problem({ start: "2026-12-31", end: "2026-12-30" }), /before the start/);
  assert.match(problem({ start: "2026-12-31", remind: "soon" }), /whole minutes/);
  assert.match(String(read({ start: "2026-12-31" })), /needs title/);
});

test("the calendar file holds whole days to the day after, escapes text and folds long lines", () => {
  const fair = event({
    title: "Fair; stand 4, hall ü",
    start: "2026-12-30",
    end: "2026-12-31",
    note: "ü".repeat(60),
    remind: "60",
  });
  const file = calendarFile(fair, NOW);
  const lines = file.split("\r\n");
  assert.ok(lines.includes("DTSTART;VALUE=DATE:20261230"));
  assert.ok(lines.includes("DTEND;VALUE=DATE:20270101"));
  assert.ok(lines.includes("SUMMARY:Fair\\; stand 4\\, hall ü"));
  assert.ok(lines.includes("TRIGGER:-PT60M"));
  assert.ok(lines.every((line) => new TextEncoder().encode(line).length <= 75));
  assert.ok(file.replaceAll("\r\n ", "").includes(`DESCRIPTION:${"ü".repeat(60)}\r\n`));
  assert.equal(calendarFile(fair, NOW + 1).match(/UID:.*/)?.[0], file.match(/UID:.*/)?.[0]);
});
