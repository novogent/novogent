import assert from "node:assert/strict";
import { test } from "node:test";

import { timeHeader } from "./chat/times.ts";
import {
  dateFormat,
  dayKey,
  dayStart,
  deviceZone,
  onReaderZone,
  readerZone,
  setReaderZone,
} from "./reader-clock.ts";

const at = Date.UTC(2026, 11, 22, 22, 30);

test("times and days follow the reader's zone, formats made before it moved included", () => {
  const clock = dateFormat("tr", { hour: "2-digit", minute: "2-digit" });
  const utc = dateFormat("tr", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  let moves = 0;
  const stop = onReaderZone(() => (moves += 1));
  setReaderZone("Europe/Istanbul");
  assert.equal(clock.format(at), "01:30");
  assert.equal(dayKey(at), "2026-12-23");
  assert.equal(dayStart("2026-12-23"), Date.UTC(2026, 11, 22, 21, 0));
  setReaderZone("America/New_York");
  assert.equal(clock.format(at), "17:30");
  assert.equal(utc.format(at), "22:30", "a format with a zone of its own keeps it");
  assert.equal(dayKey(at), "2026-12-22");
  // Six hours later it is the next day in UTC and still the same one in New York.
  const words = { today: "Today", yesterday: "Yesterday" };
  assert.equal(timeHeader(at, at + 6 * 3_600_000, "en-US", words).day, "Today");
  assert.ok(moves > 0);
  stop();
});

test("months are Gregorian in Persian too, as routines and budgets count them", () => {
  const at = Date.UTC(2026, 0, 1);
  const format = dateFormat("fa", { month: "long", day: "numeric", timeZone: "UTC" });
  assert.equal(format.format(at), "۱ ژانویه");
});

test("no choice, or a zone this runtime lacks, reads on the device's clock", () => {
  setReaderZone("Mars/Olympus_Mons");
  assert.equal(readerZone(), deviceZone());
  setReaderZone(null);
  assert.equal(readerZone(), deviceZone());
});

test("a clock time has two hour digits on a 24-hour clock and none too many on a 12-hour one", () => {
  const at = Date.UTC(2026, 0, 5, 3, 5);
  for (const hour of ["numeric", "2-digit"] as const) {
    const options = { hour, minute: "2-digit", timeZone: "UTC" } as const;
    assert.equal(dateFormat("tr", options).format(at), "03:05");
    assert.match(dateFormat("en", options).format(at), /^3:05\sAM$/);
  }
});
