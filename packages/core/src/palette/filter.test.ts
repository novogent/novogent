import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { setReaderZone } from "../reader-clock.ts";
import { openPaletteFilter, paletteFiltered, paletteSearchInput, withFilterDay } from "./filter.ts";

// Wednesday 16 December 2026, 23:30 in Istanbul.
const NOW = Date.UTC(2026, 11, 16, 20, 30);
const istanbul = (month: number, day: number) => Date.UTC(2026, month - 1, day) - 3 * 3_600_000;

beforeEach(() => setReaderZone("Europe/Istanbul"));
afterEach(() => setReaderZone(null));

test("a search asks for the writer, the Bot and the days on the reader's clock", () => {
  const open = openPaletteFilter(NOW);
  assert.equal(paletteFiltered(open), false);
  assert.deepEqual(paletteSearchInput("tea", open, NOW, "tr"), { query: "tea" });
  assert.deepEqual(
    paletteSearchInput("tea", { ...open, by: "me", botId: "bot1", period: "week" }, NOW, "tr"),
    { query: "tea", by: "me", botId: "bot1", after: istanbul(12, 14) },
  );
  assert.deepEqual(paletteSearchInput("tea", { ...open, period: "month" }, NOW, "tr"), {
    query: "tea",
    after: istanbul(12, 1),
  });
  assert.deepEqual(
    paletteSearchInput(
      "tea",
      { ...open, period: "days", from: "2026-03-01", to: "2026-03-31" },
      NOW,
      "tr",
    ),
    { query: "tea", after: istanbul(3, 1), before: istanbul(4, 1) },
    "the last day counts whole",
  );
});

test("chosen days never cross", () => {
  const open = { ...openPaletteFilter(NOW), from: "2026-03-01", to: "2026-03-31" };
  assert.deepEqual(
    [withFilterDay(open, "from", "2026-05-02"), withFilterDay(open, "to", "2026-02-01")].map(
      ({ from, to }) => [from, to],
    ),
    [
      ["2026-05-02", "2026-05-02"],
      ["2026-02-01", "2026-02-01"],
    ],
  );
});
