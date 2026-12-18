import assert from "node:assert/strict";
import { test } from "node:test";

import { markedPieces, prepareRankable, rankPrepared, type Rankable } from "./rank.ts";

const rank = (entries: Rankable[], query: string) =>
  rankPrepared(prepareRankable(entries), query).map((each) => each.entry.title);

test("matching ignores case, accents, the dotless i and typographic quotes", () => {
  const entries = [{ title: "Ayarlar" }, { title: "Işık tema" }, { title: "ada’s routines" }];
  assert.deepEqual(rank(entries, "AYAR"), ["Ayarlar"]);
  assert.deepEqual(rank(entries, "isik"), ["Işık tema"]);
  assert.deepEqual(rank(entries, "ada's"), ["ada’s routines"]);
});

test("a whole title beats its start, which beats a later word, which beats the inside of a word", () => {
  const entries = [
    { title: "Open the server" },
    { title: "Observer notes" },
    { title: "Server" },
    { title: "Server log" },
  ];
  assert.deepEqual(rank(entries, "server"), [
    "Server",
    "Server log",
    "Open the server",
    "Observer notes",
  ]);
});

test("the starts of words in order find a title by its initials", () => {
  const entries = [{ title: "New Bot" }, { title: "Notebook" }, { title: "Settings" }];
  assert.deepEqual(rank(entries, "nb"), ["New Bot"]);
  assert.deepEqual(rank(entries, "nebo"), ["New Bot"]);
});

test("short words match only at the start of a word", () => {
  const entries = [{ title: "Bora" }, { title: "Ada" }];
  assert.deepEqual(rank(entries, "o"), []);
  assert.deepEqual(rank(entries, "or"), []);
  assert.deepEqual(rank(entries, "ora"), ["Bora"]);
});

test("every word of the query must be found, in the title, the subtitle or the keywords", () => {
  const entries: Rankable[] = [
    { title: "Routines", subtitle: "ada" },
    { title: "Routines", subtitle: "bora" },
    { title: "Dark", keywords: "theme night" },
  ];
  assert.deepEqual(rank(entries, "rout bora"), ["Routines"]);
  assert.equal(rankPrepared(prepareRankable(entries), "rout bora")[0]?.entry.subtitle, "bora");
  assert.deepEqual(rank(entries, "night"), ["Dark"]);
  assert.deepEqual(rank(entries, "rout zebra"), []);
});

test("a title found by its own words outranks one found by hidden words, and a boost breaks ties", () => {
  const entries: Rankable[] = [
    { title: "Appearance", keywords: "theme" },
    { title: "Theme" },
    { title: "Routines", subtitle: "ada" },
    { title: "Routines", subtitle: "ada", boost: 12 },
  ];
  const ranked = rankPrepared(prepareRankable(entries), "theme").map((each) => each.entry.title);
  assert.deepEqual(ranked, ["Theme", "Appearance"]);
  const routines = rankPrepared(prepareRankable(entries), "routines");
  assert.equal(routines[0]?.entry.boost, 12);
});

test("marks point at the original title, so the screen bolds what matched", () => {
  const [hit] = rankPrepared(prepareRankable([{ title: "Çalışma planı" }]), "calis");
  assert.ok(hit);
  assert.deepEqual(markedPieces("Çalışma planı", hit.marks), [
    { text: "Çalış", match: true },
    { text: "ma planı", match: false },
  ]);
  const [initials] = rankPrepared(prepareRankable([{ title: "New Bot" }]), "nb");
  assert.ok(initials);
  assert.deepEqual(
    markedPieces("New Bot", initials.marks).filter((piece) => piece.match),
    [
      { text: "N", match: true },
      { text: "B", match: true },
    ],
  );
});

test("an empty query ranks nothing, and a long hidden text stays searchable", () => {
  assert.deepEqual(rank([{ title: "Ada" }], "   "), []);
  const long = Array.from({ length: 2000 }, (_value, index) => `word${index}`).join(" ");
  assert.deepEqual(rank([{ title: "Morning report", keywords: long }], "word1999"), [
    "Morning report",
  ]);
});
