import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import type { HermesHub } from "@novogent/hermes";

import { listAudit, NotUndoable, undoChange } from "./audit";
import {
  DIRECTORY_MAX_CHARS,
  directoryArgs,
  KeepsForBots,
  OrganizationDesk,
  renderDirectory,
  renderRoles,
  ReportingCycle,
} from "./organization";
import type { Actor } from "./policy";

let store: TestDatabase;
beforeEach(async () => {
  store = createTestDatabase();
  await store.db.insert(user).values([
    { id: "u1", name: "Deniz", email: "deniz@example.test", superadmin: true },
    { id: "u2", name: "Ece", email: "ece@example.test" },
  ]);
});
afterEach(() => store.close());

const owner: Actor = { kind: "person", id: "u1" };

/** A Hermes that lists Bots, each row with the name Bot Mode keeps, or none at all. */
function hubWith(
  bots: { name: string; description?: string; title?: string; is_default?: boolean }[] | null,
): () => Promise<HermesHub> {
  if (bots === null) return () => Promise.reject(new Error("Hermes is down"));
  const row = ({ title, ...bot }: (typeof bots)[number]) => ({
    ...bot,
    display_name: null,
    ...(title ? { ui_meta: { "hermes-bots": { title } } } : {}),
  });
  const hub = { listBots: async () => bots.map(row) };
  return async () => hub as unknown as HermesHub;
}

const bots = [
  { name: "ada", description: "Writes the company's copy", title: "Ada" },
  { name: "bora", description: "" },
];

test("the chart holds every person and Bot, named as on the roster, with a title and a Bot's description", async () => {
  const desk = new OrganizationDesk(store.db, hubWith(bots));
  const chart = await desk.chart(false);
  assert.equal(chart.botsRead, true);
  assert.equal(chart.canEdit, false);
  assert.deepEqual(
    chart.members.map((member) => [member.key, member.name, member.title, member.reportsTo]),
    [
      ["person:u1", "Deniz", null, null],
      ["person:u2", "Ece", null, null],
      ["bot:ada", "Ada", "Writes the company's copy", null],
      ["bot:bora", "bora", null, null],
    ],
  );
  assert.equal(chart.members[0]?.superadmin, true);
});

test("the superadmin sets titles and lines; a loop, a Bot's title and someone unknown are refused", async () => {
  const desk = new OrganizationDesk(store.db, hubWith(bots));
  let ticks = 0;
  desk.subscribe(() => (ticks += 1));

  await desk.set(owner, { key: "person:u1", title: "Founder", reportsTo: null });
  await desk.set(owner, { key: "person:u2", title: "Designer", reportsTo: "person:u1" });
  await desk.set(owner, { key: "bot:ada", reportsTo: "person:u2" });
  await desk.set(owner, { key: "bot:bora", reportsTo: "bot:ada" });
  assert.equal(ticks, 4);
  const lines = Object.fromEntries(
    (await desk.chart(true)).members.map((member) => [
      member.key,
      [member.title, member.reportsTo],
    ]),
  );
  assert.deepEqual(lines, {
    "person:u1": ["Founder", null],
    "person:u2": ["Designer", "person:u1"],
    "bot:ada": ["Writes the company's copy", "person:u2"],
    "bot:bora": [null, "bot:ada"],
  });

  // A title left out keeps the one set.
  await desk.set(owner, { key: "person:u2", reportsTo: "person:u1" });
  assert.equal((await desk.chart(true)).members[1]?.title, "Designer");

  // Ece is above ada, who is above bora, so Ece cannot report to bora.
  await assert.rejects(desk.set(owner, { key: "person:u2", reportsTo: "bot:bora" }), {
    name: "ReportingCycle",
  });
  await assert.rejects(desk.set(owner, { key: "bot:ada", reportsTo: "bot:ada" }), ReportingCycle);
  await assert.rejects(desk.set(owner, { key: "bot:ada", title: "Writer", reportsTo: null }), {
    name: "BotTitle",
  });
  await assert.rejects(desk.set(owner, { key: "bot:carol", reportsTo: null }), {
    name: "MemberNotFound",
  });
  await assert.rejects(desk.set(owner, { key: "person:u2", reportsTo: "person:nobody" }), {
    name: "MemberNotFound",
  });
});

test("a line is undone from the change log, and an undo that would close a loop is refused", async () => {
  const desk = new OrganizationDesk(store.db, hubWith(bots));
  await desk.set(owner, { key: "bot:ada", reportsTo: "bot:bora" });
  await desk.set(owner, { key: "bot:ada", reportsTo: null });
  await desk.set(owner, { key: "bot:bora", reportsTo: "bot:ada" });

  const page = await listAudit(store.db, { limit: 10 });
  const [boraLine, adaCleared] = page.entries;
  assert.ok(boraLine?.subject === "member" && adaCleared?.subject === "member");
  assert.equal(adaCleared.member, "bot:ada");
  assert.equal(adaCleared.before?.reportsTo, "bot:bora");
  assert.equal(adaCleared.after?.reportsTo, null);

  // Bringing back ada -> bora while bora -> ada stands would loop.
  await assert.rejects(undoChange(store.db, owner, adaCleared.id), ReportingCycle);
  await undoChange(store.db, owner, boraLine.id);
  assert.equal((await desk.chart(true)).members.find((m) => m.key === "bot:bora")?.reportsTo, null);
  await undoChange(store.db, owner, adaCleared.id);
  assert.equal(
    (await desk.chart(true)).members.find((m) => m.key === "bot:ada")?.reportsTo,
    "bot:bora",
  );
  await assert.rejects(undoChange(store.db, owner, boraLine.id), NotUndoable);

  // People's names come with the entry; a Bot's come from the roster.
  await desk.set(owner, { key: "person:u2", reportsTo: "person:u1" });
  const [named] = (await listAudit(store.db, { limit: 1 })).entries;
  assert.ok(named?.subject === "member");
  assert.deepEqual(named.names, { "person:u2": "Ece", "person:u1": "Deniz" });
});

test("a Bot writes what it keeps and the directory every Bot reads follows; the owner's edit undoes", async () => {
  const published: string[] = [];
  const desk = new OrganizationDesk(store.db, hubWith(bots), {
    publish: async (files) => {
      if (files["directory.md"] !== undefined) published.push(files["directory.md"]);
    },
  });
  await desk.keep("ada", directoryArgs.parse({ keeps: "- The price list\nSupplier contacts" }));
  await desk.settled();
  const ada = (await desk.chart(false)).members.find((member) => member.key === "bot:ada");
  assert.equal(ada?.keeps, "- The price list\nSupplier contacts");
  assert.match(
    published.at(-1) ?? "",
    /^- Ada \(@ada\), Writes the company's copy\. Keeps: The price list; Supplier contacts$/m,
  );
  const [byBot] = (await listAudit(store.db, { limit: 1 })).entries;
  assert.deepEqual(byBot?.actor.kind, "bot");

  // The same entry again writes nothing; a person cannot have one.
  await desk.keep("ada", directoryArgs.parse({ keeps: "- The price list\nSupplier contacts" }));
  await desk.settled();
  assert.equal(published.length, 1);
  await assert.rejects(
    desk.set(owner, { key: "person:u2", reportsTo: null, keeps: "The keys" }),
    KeepsForBots,
  );

  await desk.set(owner, { key: "bot:ada", reportsTo: null, keeps: "The brand book" });
  const [edit] = (await listAudit(store.db, { limit: 1 })).entries;
  assert.ok(edit?.subject === "member");
  await undoChange(store.db, owner, edit.id);
  desk.changedElsewhere();
  await desk.settled();
  assert.match(published.at(-1) ?? "", /Keeps: The price list; Supplier contacts/);

  await desk.keep("ada", directoryArgs.parse({ keeps: "  " }));
  await desk.settled();
  assert.equal(
    published.at(-1),
    "",
    "an empty entry clears it, and with none the section is empty",
  );
});

test("a long directory fits its limit: entries clip, then the last Bots give way to a count", () => {
  const many = (count: number, keeps: string) =>
    Array.from({ length: count }, (_, index) => ({
      id: `bot-${index}`,
      name: `Bot ${String(index).padStart(3, "0")}`,
      title: "Keeps the company running",
      keeps,
    }));
  const clipped = renderDirectory(many(8, "x".repeat(600)));
  assert.ok(clipped.length <= DIRECTORY_MAX_CHARS);
  assert.equal(clipped.match(/^- /gm)?.length, 8, "every Bot stays, with a shorter entry");
  const counted = renderDirectory(many(80, "The ledger"));
  assert.ok(counted.length <= DIRECTORY_MAX_CHARS);
  assert.match(counted, /\((\d+) more Bots keep things too\.\)$/);
  assert.equal(renderDirectory([]), "");
});

test("each Bot's place follows the chart: whom it reports to, whose team it leads, and the main Bot's work", async () => {
  const roles: Record<string, string>[] = [];
  const main = { name: "default", is_default: true };
  const desk = new OrganizationDesk(store.db, hubWith([...bots, main]), {
    publish: async (files) => {
      if (files["roles.json"] !== undefined) roles.push(JSON.parse(files["roles.json"]));
    },
  });
  await desk.set(owner, { key: "bot:ada", reportsTo: "person:u1" });
  await desk.set(owner, { key: "bot:bora", reportsTo: "bot:ada" });
  await desk.set(owner, { key: "person:u2", reportsTo: "bot:ada", title: "Designer" });
  await desk.settled();
  const place = roles.at(-1) ?? {};
  assert.equal(
    place.ada,
    [
      "## Your place in the company",
      "You report to Deniz, a person.",
      "Reporting to you: bora (@bora), a Bot; Ece, a person: Designer.",
      "You lead their team: people bring the team's work to you, and you hand it to the Bots who report to you with assign_work.",
    ].join("\n"),
  );
  // The main Bot, the profile Hermes marks as the default, takes the work nobody keeps.
  assert.match(place.default ?? "", /^You are the company's main Bot: .*assign_work/m);
  assert.match(
    place.bora ?? "",
    /^You report to Ada \(@ada\), a Bot: Writes the company's copy\.$/m,
  );
  assert.doesNotMatch(place.bora ?? "", /assign_work/, "a Bot nobody reports to leads no work");

  // A Bot with no line either way gets no section, unless it is the main Bot.
  const chart = await desk.chart(false);
  const unlined = chart.members.map((member) => ({ ...member, reportsTo: null }));
  assert.deepEqual(renderRoles(unlined, null), {});
  assert.deepEqual(Object.keys(renderRoles(unlined, "default")), ["default"]);
});

test("while Hermes cannot be reached the chart shows people, keeping their lines to Bots", async () => {
  await new OrganizationDesk(store.db, hubWith(bots)).set(owner, {
    key: "person:u2",
    reportsTo: "bot:ada",
  });
  const chart = await new OrganizationDesk(store.db, hubWith(null)).chart(true);
  assert.equal(chart.botsRead, false);
  assert.deepEqual(
    chart.members.map((member) => [member.key, member.reportsTo]),
    [
      ["person:u1", null],
      ["person:u2", "bot:ada"],
    ],
  );
  // A Bot that left takes its lines with it once the Bots are read.
  const gone = await new OrganizationDesk(store.db, hubWith([{ name: "bora" }])).chart(true);
  assert.equal(gone.members.find((member) => member.key === "person:u2")?.reportsTo, null);
});
