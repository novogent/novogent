import assert from "node:assert/strict";
import { test } from "node:test";

import type { Ask } from "@novogent/api/schemas/chat";
import type { CallerRosterBot, RosterWork } from "@novogent/api/schemas/roster";
import { MARKED_UNREAD } from "@novogent/api/schemas/seen";
import { plainLook } from "@novogent/avatar";

import {
  blockRows,
  faceOf,
  filterCounts,
  filteredLines,
  groupRosterRow,
  homeRosterRow,
  LOOSE_PLACE,
  mainRosterRow,
  neighbourBot,
  nowOf,
  relativeTime,
  movePlace,
  orderSections,
  PINNED_PLACE,
  rosterBlocks,
  rosterRows,
  runningReview,
  subtitleOf,
  suggestionFor,
  waitingCards,
  welcomeBots,
  type RestedAt,
  type RosterBlock,
} from "./roster.ts";

const MIN = 60_000;

function bot(
  id: string,
  overrides: Partial<CallerRosterBot> = {},
  extra: Partial<CallerRosterBot["bot"]> = {},
) {
  const entry: CallerRosterBot = {
    bot: {
      id,
      profileName: id,
      name: id[0]?.toUpperCase() + id.slice(1),
      description: "",
      hue: null,
      template: null,
      section: null,
      model: null,
      isDefault: id === "default",
      avatar: plainLook(),
      image: null,
      ...extra,
    },
    live: { running: false, activity: null, asks: [], ended: null },
    elsewhere: [],
    last: null,
    sectionId: null,
    reachable: true,
    can: { message: true, share: true, assign: true, manage: true },
    ...overrides,
  };
  return entry;
}

const routineRun: RosterWork = {
  kind: "routine",
  title: "Daily report",
  review: null,
  groupId: null,
  source: null,
  waiting: false,
};
/** A chat in another app held by a question for whoever runs it there. */
const heldChat: RosterWork = {
  kind: "chat",
  title: null,
  groupId: null,
  source: "telegram",
  waiting: true,
};

const question: Ask = {
  kind: "question",
  id: "q1",
  questions: [{ id: "a", text: "Which  city?", choices: [], multiple: false }],
};

const rows = (bots: CallerRosterBot[], rested: RestedAt = {}, now = 100 * MIN) =>
  rosterRows({ bots, primaryId: null, rested, seen: {}, doneUntil: {}, viewing: null, now });

test("the Bot Chat's live view wins over the polled list, and a request beats everything", () => {
  const now = 1000;
  const waiting = bot("ada", {
    live: { running: true, activity: { kind: "writing" }, asks: [question], ended: null },
  });
  assert.equal(faceOf(waiting, undefined, now), "waiting");
  assert.deepEqual(subtitleOf(waiting), {
    kind: "ask",
    need: { kind: "question", detail: "Which city?" },
    ask: question,
  });

  const thinking = bot("ada", {
    live: { running: true, activity: { kind: "thinking" }, asks: [], ended: null },
    elsewhere: [heldChat],
  });
  assert.equal(
    faceOf(thinking, undefined, now),
    "thinking",
    "live state wins over the polled list",
  );

  const step = bot("ada", {
    live: { running: true, activity: { kind: "step", tool: "web_search" }, asks: [], ended: null },
  });
  assert.equal(faceOf(step, undefined, now), "working");

  assert.equal(faceOf(bot("ada", { elsewhere: [routineRun] }), undefined, now), "working");
  assert.equal(
    faceOf(bot("ada", { elsewhere: [heldChat] }), undefined, now),
    "working",
    "a question elsewhere is for whoever runs it there, not the person",
  );
  assert.equal(faceOf(bot("ada"), now + 10, now), "done", "a finish smiles for a moment");
  assert.equal(faceOf(bot("ada"), now - 10, now), "idle");
  assert.equal(
    faceOf(bot("ada", { reachable: false, elsewhere: [routineRun] }), undefined, now),
    "offline",
  );
});

test("the second line falls back from the last message to the role to the main Bot's words", () => {
  assert.deepEqual(subtitleOf(bot("ada", { last: { text: "  Done,\nsent. ", at: 1 } })), {
    kind: "message",
    text: "Done, sent.",
  });
  const stopped = { text: "", at: 1, failed: true as const };
  assert.deepEqual(subtitleOf(bot("ada", { last: stopped, carriesOnAt: 5 })), {
    kind: "carriesOn",
    at: 5,
  });
  assert.deepEqual(subtitleOf(bot("ada", { last: stopped })), { kind: "failed" });
  assert.deepEqual(
    subtitleOf(
      bot("ada", {
        last: { text: "## Summary\n\n- **Sales** up, see [the sheet](https://x.test/s)", at: 1 },
      }),
    ),
    { kind: "message", text: "Summary Sales up, see the sheet" },
  );
  assert.deepEqual(
    subtitleOf(
      bot(
        "ada",
        { last: { text: "```\nrm -rf old\n```", at: 1 } },
        { description: "Writes the newsletter" },
      ),
    ),
    { kind: "role", text: "Writes the newsletter" },
    "a preview of only code falls back to the role",
  );
  assert.deepEqual(subtitleOf(bot("ada", {}, { description: "Writes the newsletter" })), {
    kind: "role",
    text: "Writes the newsletter",
  });
  assert.deepEqual(subtitleOf(bot("default")), { kind: "main" });
  assert.deepEqual(subtitleOf(bot("bora")), { kind: "empty" });
  assert.deepEqual(subtitleOf(bot("bora", { elsewhere: [routineRun, heldChat] })), {
    kind: "elsewhere",
    work: routineRun,
  });
  assert.deepEqual(subtitleOf(bot("bora", { reachable: false })), { kind: "unreachable" });
});

test("only a unique company main can receive work by default", () => {
  const main = bot("first", {}, { isDefault: true });
  const other = bot("second", {}, { isDefault: false, profileName: "default" });
  assert.equal(mainRosterRow(rows([other]).rows), null);
  assert.equal(mainRosterRow(rows([other, main]).rows)?.id, "first");
  assert.equal(mainRosterRow(rows([main, bot("default")]).rows), null);
});

test("the home opens on the chosen Bot, the main one or the only one the person may talk to", () => {
  const silent = { message: false, share: false, assign: true, manage: false };
  const [main, ada, bora] = [bot("default"), bot("ada"), bot("bora")];
  const home = (bots: CallerRosterBot[], primaryId: string | null) =>
    homeRosterRow(rows(bots).rows, primaryId)?.id ?? null;
  assert.equal(home([main, ada, bora], "bora"), "bora");
  assert.equal(home([main, ada, bora], null), "default");
  assert.equal(home([main, ada], "gone"), "default", "a choice that is gone opens nothing hidden");
  assert.equal(home([ada, bora], null), null, "several and no choice: the home asks");
  assert.equal(home([ada, bot("bora", { can: silent })], null), "ada");
  assert.equal(home([bot("ada", { can: silent })], "ada"), null);
  assert.deepEqual(
    rosterRows({
      bots: [main, ada, bora],
      primaryId: "bora",
      rested: {},
      seen: {},
      doneUntil: {},
      viewing: null,
      now: 0,
    }).rows.map(({ id }) => id),
    ["bora", "ada", "default"],
  );
});

test("a Bot at work before its last message was read takes its place once it is", () => {
  const elsewhere = [routineRun];
  const early = rows([bot("ada", { elsewhere }), bot("bora", { last: { text: "b", at: MIN } })]);
  const read = rows(
    [
      bot("ada", { elsewhere, last: { text: "a", at: 9 * MIN } }),
      bot("bora", { last: { text: "b", at: MIN } }),
    ],
    early.rested,
  );
  assert.deepEqual(
    read.rows.map((row) => row.id),
    ["ada", "bora"],
  );
});

test("the main Bot leads the rows, the rest are newest first, and a Bot at work keeps its place", () => {
  const first = rows([
    bot("ada", { last: { text: "a", at: 10 * MIN } }),
    bot("bora", { last: { text: "b", at: 20 * MIN } }),
    bot("default", { last: { text: "c", at: 10 * MIN } }),
  ]);
  assert.deepEqual(
    first.rows.map((row) => row.id),
    ["default", "bora", "ada"],
  );

  // Ada starts working: Hermes stamps her chat newer at every step, but she stays where she was.
  const working = rows(
    [
      bot("ada", {
        last: { text: "a", at: 30 * MIN },
        live: { running: true, activity: { kind: "thinking" }, asks: [], ended: null },
      }),
      bot("bora", { last: { text: "b", at: 20 * MIN } }),
      bot("default", { last: { text: "c", at: 10 * MIN } }),
    ],
    first.rested,
  );
  assert.deepEqual(
    working.rows.map((row) => row.id),
    ["default", "bora", "ada"],
  );

  // Her reply lands: now she moves, once.
  const replied = rows(
    [
      bot("ada", { last: { text: "a", at: 31 * MIN } }),
      bot("bora", { last: { text: "b", at: 20 * MIN } }),
      bot("default", { last: { text: "c", at: 10 * MIN } }),
    ],
    working.rested,
  );
  assert.deepEqual(
    replied.rows.map((row) => row.id),
    ["default", "ada", "bora"],
  );
});

test("a chat that moved after the person looked is unread, except while it works or is on screen", () => {
  const ada = bot("ada", { last: { text: "new", at: 50 * MIN } });
  const input = { primaryId: null, rested: {}, doneUntil: {}, now: 60 * MIN };
  const unread = rosterRows({ ...input, bots: [ada], seen: { ada: 40 * MIN }, viewing: null });
  assert.equal(unread.rows[0]?.unread, true);
  const looked = rosterRows({ ...input, bots: [ada], seen: { ada: 50 * MIN }, viewing: null });
  assert.equal(looked.rows[0]?.unread, false);
  const onScreen = rosterRows({ ...input, bots: [ada], seen: { ada: 40 * MIN }, viewing: "ada" });
  assert.equal(onScreen.rows[0]?.unread, false);
  const busy = rosterRows({
    ...input,
    bots: [{ ...ada, elsewhere: [routineRun] }],
    seen: { ada: 40 * MIN },
    viewing: null,
  });
  assert.equal(busy.rows[0]?.unread, false, "its activity shows instead of the dot");
  const neverSeen = rosterRows({ ...input, bots: [ada], seen: {}, viewing: null });
  assert.equal(neverSeen.rows[0]?.unread, false);
});

test("a chat its person marked as unread keeps its dot, also with nothing new in it", () => {
  const ada = bot("ada", { last: { text: "old", at: 40 * MIN } });
  const input = { primaryId: null, rested: {}, doneUntil: {}, now: 60 * MIN };
  const marked = { ada: MARKED_UNREAD };
  const away = rosterRows({ ...input, bots: [ada], seen: marked, viewing: null });
  assert.equal(away.rows[0]?.unread, true);
  const open = rosterRows({ ...input, bots: [ada], seen: marked, viewing: "ada" });
  assert.equal(open.rows[0]?.unread, false);
});

test("Bots met for the first time start as read", () => {
  const welcomed = welcomeBots({ ada: 5 }, [
    bot("ada"),
    bot("bora", { last: { text: "x", at: 9 } }),
  ]);
  assert.deepEqual(welcomed, { ada: 5, bora: 9 });
  assert.equal(welcomeBots({ ada: 5 }, [bot("ada")]), null);
});

test("sections list loose Bots first, fold away but keep the selected Bot, and say when empty", () => {
  const ordered = rows([
    bot("ada", { last: { text: "a", at: 3 * MIN }, sectionId: "s1" }),
    bot("bora", { last: { text: "b", at: 2 * MIN }, sectionId: "s1" }),
    bot("default", { last: { text: "c", at: 1 * MIN } }),
    bot("cem", { last: { text: "d", at: 4 * MIN }, sectionId: "gone" }),
  ]).rows;
  const sections = [
    { id: "s1", name: "Clients" },
    { id: "s2", name: "Home" },
  ];
  const shown = (blocks: RosterBlock[]) =>
    blocks.flatMap((block) => [
      ...(block.header ? [`#${block.section?.name ?? "loose"}`] : []),
      ...block.lines.map((line) => (line.kind === "empty" ? "(empty)" : line.row.id)),
    ]);
  const base = { rows: ordered, groups: [], sections, looseAt: 0, selectedId: null };
  assert.deepEqual(
    shown(rosterBlocks({ ...base, folded: new Set() })),
    ["default", "cem", "#Clients", "ada", "bora", "#Home", "(empty)"],
    "a Bot on an unknown section stays loose",
  );
  const folded = rosterBlocks({ ...base, folded: new Set(["s1", "s2"]), selectedId: "bora" });
  assert.deepEqual(shown(folded), ["default", "cem", "#Clients", "bora", "#Home"]);
  assert.equal(folded[1]?.members.length, 2);
  assert.deepEqual(
    blockRows(folded).map((row) => row.id),
    ["default", "cem", "bora"],
  );
});

test("the Bots on no section move among the sections under their own header, and keep their place when empty", () => {
  const sections = [
    { id: "s1", name: "Clients" },
    { id: "s2", name: "Home" },
  ];
  const ordered = rows([
    bot("ada", { last: { text: "a", at: 3 * MIN }, sectionId: "s1" }),
    bot("default", { last: { text: "c", at: 1 * MIN } }),
  ]).rows;
  const blocks = rosterBlocks({
    rows: ordered,
    groups: [],
    sections,
    looseAt: 1,
    folded: new Set(),
    selectedId: null,
  });
  assert.deepEqual(
    blocks.map((block) => [block.id, block.header, block.place]),
    [
      ["s1", true, 0],
      [LOOSE_PLACE, true, 1],
      ["s2", true, 2],
    ],
  );
  const filed = rosterBlocks({
    rows: ordered.map((row) => ({ ...row, sectionId: "s2" })),
    groups: [],
    sections,
    looseAt: 1,
    folded: new Set(),
    selectedId: null,
  });
  assert.deepEqual(
    filed.map((block) => [block.id, block.place]),
    [
      ["s1", 0],
      ["s2", 2],
    ],
  );
});

test("pinned chats come first in the order they were pinned, and only there", () => {
  const ordered = rows([
    bot("ada", { last: { text: "a", at: 3 * MIN } }),
    bot("bora", { last: { text: "b", at: 2 * MIN }, sectionId: "ops" }),
    bot("cem", { last: { text: "c", at: MIN } }),
  ]).rows;
  const blocks = (pinned: string[], folded: string[] = []) =>
    rosterBlocks({
      rows: ordered,
      groups: [],
      sections: [{ id: "ops", name: "Ops" }],
      looseAt: 0,
      folded: new Set(folded),
      selectedId: "bora",
      pinned,
    });
  const seen = (found: RosterBlock[]) =>
    found.map((block) => [
      block.id,
      block.lines.map((line) => (line.kind === "empty" ? "empty" : line.row.id)),
    ]);
  assert.deepEqual(seen(blocks(["cem", "gone", "bora"])), [
    [PINNED_PLACE, ["cem", "bora"]],
    [LOOSE_PLACE, ["ada"]],
    ["ops", []],
  ]);
  assert.equal(blocks(["cem"])[1]?.header, true);
  // Folded, the block keeps the chat on screen; pins of nobody here leave no block.
  assert.deepEqual(seen(blocks(["cem", "bora"], [PINNED_PLACE]))[0], [PINNED_PLACE, ["bora"]]);
  assert.equal(seen(blocks(["gone"]))[0]?.[0], LOOSE_PLACE);
});

test("a person's order puts sections and the Bots on no section where they moved them", () => {
  const sections = [
    { id: "s1", name: "Clients" },
    { id: "s2", name: "Home" },
    { id: "s3", name: "New" },
  ];
  // s3 was made after the person last ordered; "gone" was deleted since.
  const ordered = orderSections(sections, ["s2", "gone", LOOSE_PLACE, "s1"]);
  assert.deepEqual(
    [ordered.sections.map((section) => section.id), ordered.looseAt],
    [["s2", "s1", "s3"], 1],
  );
  assert.deepEqual(movePlace(ordered, "s3", 0), ["s3", "s2", LOOSE_PLACE, "s1"]);
  assert.deepEqual(movePlace(ordered, LOOSE_PLACE, 3), ["s2", "s1", "s3", LOOSE_PLACE]);
  assert.deepEqual(orderSections(sections, []).looseAt, 0, "with no order, they come first");
  assert.deepEqual(movePlace(ordered, "unknown", 0), ["s2", LOOSE_PLACE, "s1", "s3"]);
});

test("Working keeps the Bots and groups at work, Waiting those waiting for the person, folded or not", () => {
  const ordered = rows([
    bot("ada", { live: { running: true, activity: { kind: "thinking" }, asks: [], ended: null } }),
    bot("bora", { elsewhere: [routineRun], sectionId: "s1" }),
    bot("cem", { live: { running: false, activity: null, asks: [question], ended: null } }),
    bot("default"),
  ]).rows;
  const group = (id: string, state: { working: boolean; waiting: boolean }) =>
    groupRosterRow(
      { id, name: id, members: [], createdAt: 0, at: 0, seq: 1, recent: [], ...state },
      false,
    );
  const groups = [
    group("g-talk", { working: true, waiting: false }),
    group("g-ask", { working: false, waiting: true }),
  ];
  const input = {
    rows: ordered,
    groups,
    sections: [{ id: "s1", name: "Clients" }],
    looseAt: 0,
    folded: new Set(["s1"]),
    selectedId: null,
  };
  const ids = (filter: "working" | "waiting") =>
    filteredLines(input, filter).map((line) => (line.kind === "empty" ? "" : line.row.id));
  assert.deepEqual(ids("working").sort(), ["ada", "bora", "g-talk"]);
  assert.deepEqual(ids("waiting").sort(), ["cem", "g-ask"]);
  assert.deepEqual(filterCounts(ordered, groups), { all: 6, working: 3, waiting: 2 });
});

test("a question in the reader's own topic waits for them, and the row names the topic", () => {
  const asking = { ...heldChat, topic: "t1", title: "Launch" };
  const entry = bot("bora", { elsewhere: [heldChat, asking] });
  assert.equal(faceOf(entry, undefined, 0), "waiting");
  assert.deepEqual(subtitleOf(entry), { kind: "elsewhere", work: asking });
});

test("only the Bot Chat's questions make a waiting card; work held elsewhere does not", () => {
  const cards = waitingCards(
    rows([
      bot("ada", { live: { running: false, activity: null, asks: [question], ended: null } }),
      bot("bora", { elsewhere: [heldChat] }),
      bot("cem"),
    ]).rows,
  );
  assert.deepEqual(
    cards.map((card) => [card.bot.id, card.need.detail]),
    [["ada", "Which city?"]],
  );
});

test("the face's panel lists the chat first, then the work elsewhere; nothing for an unreachable Bot", () => {
  const second: Ask = { ...question, id: "q2" };
  assert.deepEqual(
    nowOf(
      bot("ada", {
        live: {
          running: true,
          activity: { kind: "writing" },
          asks: [question, second],
          ended: null,
        },
        elsewhere: [heldChat, routineRun],
      }),
    ),
    {
      chat: { kind: "ask", need: { kind: "question", detail: "Which city?" }, more: 1 },
      work: [heldChat, routineRun],
    },
  );
  assert.deepEqual(
    nowOf(
      bot("ada", {
        live: { running: true, activity: null, asks: [], ended: null },
      }),
    ),
    { chat: { kind: "activity", activity: { kind: "thinking" } }, work: [] },
    "a reply known only to be running reads as thinking",
  );
  assert.deepEqual(
    nowOf(bot("bora")),
    { chat: null, work: [] },
    "a Bot at rest, or one without a Bot Chat",
  );
  assert.deepEqual(nowOf(bot("bora", { reachable: false, elsewhere: [routineRun] })), {
    chat: null,
    work: [],
  });
});

test("times read like a messaging app's list", () => {
  const now = new Date(2026, 10, 11, 18, 0).getTime();
  assert.deepEqual(relativeTime(now - 20_000, now), { unit: "now" });
  assert.deepEqual(relativeTime(now - 4 * MIN, now), { unit: "minutes", count: 4 });
  assert.deepEqual(relativeTime(now - 3 * 60 * MIN, now), { unit: "hours", count: 3 });
  const lateYesterday = new Date(2026, 10, 10, 23, 30).getTime();
  assert.deepEqual(relativeTime(lateYesterday, now), { unit: "yesterday" });
  const tuesday = new Date(2026, 10, 7, 9, 0).getTime();
  assert.deepEqual(relativeTime(tuesday, now), { unit: "weekday", at: tuesday });
  const october = new Date(2026, 9, 12, 9, 0).getTime();
  assert.deepEqual(relativeTime(october, now), { unit: "date", at: october, withYear: false });
  const lastYear = new Date(2025, 9, 12, 9, 0).getTime();
  assert.deepEqual(relativeTime(lastYear, now), { unit: "date", at: lastYear, withYear: true });
});

test("suggestions: another Bot when there is one, sorting from seven without sections", () => {
  const none = new Set<"another" | "sort">();
  assert.equal(
    suggestionFor({ bots: 1, sections: 0, canSort: true, canMake: true, dismissed: none }),
    "another",
  );
  assert.equal(
    suggestionFor({
      bots: 1,
      sections: 0,
      canSort: true,
      canMake: true,
      dismissed: new Set(["another"]),
    }),
    null,
  );
  assert.equal(
    suggestionFor({ bots: 3, sections: 0, canSort: true, canMake: true, dismissed: none }),
    null,
  );
  assert.equal(
    suggestionFor({ bots: 7, sections: 0, canSort: true, canMake: true, dismissed: none }),
    "sort",
  );
  assert.equal(
    suggestionFor({ bots: 7, sections: 1, canSort: true, canMake: true, dismissed: none }),
    null,
  );
  assert.equal(
    suggestionFor({ bots: 9, sections: 0, canSort: false, canMake: true, dismissed: none }),
    null,
  );
});

test("walking the list by keyboard stops at either end", () => {
  const all = rows([
    bot("ada", { last: { text: "a", at: 3 } }),
    bot("bora", { last: { text: "b", at: 2 } }),
  ]).rows;
  assert.equal(neighbourBot(all, "ada", 1), "bora");
  assert.equal(neighbourBot(all, "bora", 1), null);
  assert.equal(neighbourBot(all, "ada", -1), null);
  assert.equal(neighbourBot(all, null, 1), "ada");
  assert.equal(neighbourBot(all, null, -1), "bora");
});

test("a review running on a Bot is found among the rows, and a plain routine is not one", () => {
  const review: RosterWork = { ...routineRun, title: "Weekly review", review: "weekly_review" };
  assert.equal(runningReview(rows([bot("ada", { elsewhere: [routineRun] })]).rows), null);
  const found = runningReview(
    rows([bot("bora"), bot("ada", { elsewhere: [routineRun, review] })]).rows,
  );
  assert.equal(found?.bot.id, "ada");
  assert.equal(found?.review, "weekly_review");
});
