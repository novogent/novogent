import assert from "node:assert/strict";
import { test } from "node:test";

import {
  addPaletteRecent,
  paletteCatalog,
  paletteKeep,
  paletteMove,
  paletteResults,
  readPaletteRecents,
  type PaletteCatalogInput,
  type PaletteEntry,
} from "./catalog.ts";
import { prepareRankable } from "./rank.ts";

const all = { message: true, assign: true, manage: true };

const input = (over: Partial<PaletteCatalogInput> = {}): PaletteCatalogInput => ({
  bots: [
    { id: "default", name: "Neo", chatBusy: false, can: all },
    { id: "ada", name: "ada", chatBusy: true, can: all },
    { id: "bora", name: "bora", chatBusy: false, can: all },
  ],
  currentBotId: null,
  superadmin: false,
  canMake: false,
  canInvite: false,
  keyboard: true,
  theme: "system",
  textSize: "default",
  language: "en",
  languages: ["tr", "en"],
  ...over,
});

const ids = (items: { id: string }[]) => items.map((item) => item.id);

test("the catalog offers a stop only for a Bot whose chat is busy, and an owner's pages only to the superadmin", () => {
  const items = paletteCatalog(input());
  assert.ok(ids(items).includes("stop:ada"));
  assert.ok(!ids(items).includes("stop:bora"));
  const owners = ids(paletteCatalog(input({ superadmin: true, canMake: true, canInvite: true })));
  for (const page of [
    "page:people",
    "page:changes",
    "page:section.backups",
    "setting:backupSchedule",
    "new-bot",
  ]) {
    assert.ok(!ids(items).includes(page));
    assert.ok(owners.includes(page));
  }
  const inviter = ids(paletteCatalog(input({ canInvite: true })));
  assert.ok(inviter.includes("page:people") && !inviter.includes("page:changes"));
});

test("a Bot's screens follow what the person may do with it", () => {
  const screens = (can: Partial<typeof all>, superadmin = false) => {
    const none = { message: false, assign: false, manage: false };
    const bots = [{ id: "ada", name: "ada", chatBusy: true, can: { ...none, ...can } }];
    return ids(paletteCatalog(input({ bots, superadmin })))
      .filter((id) => /^(bot|stop):/.test(id))
      .map((id) => id.replace("bot:ada:", ""));
  };
  assert.deepEqual(screens({ message: true }), ["stop:ada", "about", "following"]);
  assert.deepEqual(screens({ assign: true }), [
    "about",
    "routines",
    "following",
    "newRoutine",
    "mail",
    "meetings",
  ]);
  assert.deepEqual(screens({ manage: true }), [
    "about",
    "following",
    "abilities",
    "connections",
    "passwords",
  ]);
  const owners = screens({ manage: true }, true);
  assert.ok(owners.includes("memory") && owners.includes("conversations"));
  const without = ids(paletteCatalog(input({ lacks: ["following"] })));
  assert.ok(!without.includes("bot:ada:following"), "a client without the page does not offer it");
});

test("keyboard help is offered only on a device with a keyboard", () => {
  assert.ok(ids(paletteCatalog(input())).includes("shortcuts"));
  assert.ok(!ids(paletteCatalog(input({ keyboard: false }))).includes("shortcuts"));
});

test("the current theme, text size and language are marked as the choice in use", () => {
  const items = paletteCatalog(input({ theme: "dark", textSize: "large", language: "tr" }));
  const current = items.filter((item) => item.current).map((item) => item.id);
  assert.deepEqual(current, ["theme:dark", "text-size:large", "language:tr"]);
});

test("the Bot on screen leads the suggestions, stop first while its chat is busy", () => {
  const items = paletteCatalog(input({ currentBotId: "ada", canMake: true }));
  assert.ok(!ids(paletteCatalog(input())).includes("new-bot"), "not everyone makes a Bot");
  const suggested = items
    .filter((item) => item.suggested !== undefined)
    .sort((a, b) => (a.suggested ?? 0) - (b.suggested ?? 0))
    .map((item) => item.id);
  assert.deepEqual(suggested.slice(0, 5), [
    "stop:ada",
    "bot:ada:about",
    "bot:ada:routines",
    "give-task",
    "new-bot",
  ]);
  const boosted = items.filter((item) => (item.boost ?? 0) >= 12).map((item) => item.id);
  assert.ok(boosted.every((id) => id.includes("ada")));
  assert.ok(boosted.includes("bot:ada:abilities"));
});

const entry = (
  id: string,
  section: PaletteEntry["section"],
  title: string,
  more: Partial<PaletteEntry> = {},
) => ({
  id,
  section,
  title,
  ...more,
});

const entries: PaletteEntry[] = [
  entry("chat:ada", "bots", "ada"),
  entry("chat:bora", "bots", "bora"),
  entry("topic:bora:t1", "topics", "İzin planı", { subtitle: "bora" }),
  entry("page:settings", "pages", "Settings", { suggested: 1 }),
  entry("new-bot", "commands", "New Bot", { suggested: 0 }),
  entry("bot:ada:routines", "commands", "ada’s routines"),
  entry("routine:r1", "routines", "Morning report", { subtitle: "bora" }),
  entry("message:ada", "messages", "ada", { found: true }),
];

test("with nothing typed the palette shows the first Bots, or what was opened lately, and the suggestions", () => {
  const prepared = prepareRankable(entries);
  const fresh = paletteResults(prepared, "", []);
  assert.deepEqual(
    fresh.map((section) => [section.section, section.items.map((item) => item.entry.id)]),
    [
      ["bots", ["chat:ada", "chat:bora"]],
      ["suggested", ["new-bot", "page:settings"]],
    ],
  );
  const back = paletteResults(prepared, "", ["page:settings", "gone", "chat:bora"]);
  assert.deepEqual(
    back.map((section) => [section.section, section.items.map((item) => item.entry.id)]),
    [
      ["recent", ["page:settings", "chat:bora"]],
      ["suggested", ["new-bot"]],
    ],
  );
});

test("a query shows each section's matches in the palette's order, and found passages as given", () => {
  const found = paletteResults(prepareRankable(entries), "ada", []);
  assert.deepEqual(
    found.map((section) => [section.section, section.items.map((item) => item.entry.id)]),
    [
      ["bots", ["chat:ada"]],
      ["commands", ["bot:ada:routines"]],
      ["messages", ["message:ada"]],
    ],
  );
  const routine = paletteResults(prepareRankable(entries), "morning", []);
  assert.deepEqual(
    routine.map((section) => section.section),
    ["routines", "messages"],
  );
  const [topics] = paletteResults(prepareRankable(entries), "izin", []);
  assert.equal(topics?.section, "topics");
  assert.deepEqual(topics?.items[0]?.marks, [[0, 4]]);
});

test("a busy Bot's name offers its Stop ahead of its many screens", () => {
  const titled = paletteCatalog(input({ superadmin: true })).map((item) =>
    entry(
      item.id,
      item.section,
      item.id.startsWith("stop:") ? `Stop ${item.botName}` : `${item.botName}’s page`,
      item.boost === undefined ? {} : { boost: item.boost },
    ),
  );
  const [commands] = paletteResults(prepareRankable(titled), "ada", []);
  assert.equal(commands?.items[0]?.entry.id, "stop:ada");
});

test("the highlight stays on its entry while the list changes, and arrows wrap", () => {
  assert.equal(paletteKeep(["a", "b", "c"], "b"), "b");
  assert.equal(paletteKeep(["a", "c"], "b"), "a");
  assert.equal(paletteKeep([], "b"), null);
  assert.equal(paletteMove(["a", "b", "c"], "c", 1), "a");
  assert.equal(paletteMove(["a", "b", "c"], "a", -1), "c");
  assert.equal(paletteMove(["a", "b"], null, -1), "b");
  assert.equal(paletteMove([], "a", 1), null);
});

test("recent entries keep the newest twelve without repeats, and broken storage reads as none", () => {
  let recents: string[] = [];
  for (let i = 0; i < 14; i++) recents = addPaletteRecent(recents, `id${i}`);
  recents = addPaletteRecent(recents, "id5");
  assert.equal(recents.length, 12);
  assert.equal(recents[0], "id5");
  assert.equal(recents.filter((id) => id === "id5").length, 1);
  assert.deepEqual(readPaletteRecents(JSON.stringify(recents)), recents);
  assert.deepEqual(readPaletteRecents("{broken"), []);
  assert.deepEqual(readPaletteRecents('{"a":1}'), []);
  assert.deepEqual(readPaletteRecents(null), []);
  assert.deepEqual(readPaletteRecents('["ok", 3]'), ["ok"]);
});
