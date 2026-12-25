import assert from "node:assert/strict";
import { test } from "node:test";

import type { DecisionView } from "@novogent/api/schemas/company";

import {
  DecisionNews,
  desktopAttention,
  RosterNews,
  rosterWords,
  type NoteChoices,
  type RosterRow,
} from "@novogent/core/desktop";

const say = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${Object.values(values).join("|")}` : key;
const words = rosterWords(say, "en");
const heard: NoteChoices = {
  hideContent: false,
  quietHours: null,
  bots: { default: "all", bots: {} },
};

const row = (id: string, change: Partial<RosterRow>): RosterRow =>
  ({
    id,
    bot: { id, name: id.toUpperCase(), isDefault: false },
    face: "idle",
    subtitle: { kind: "message", text: "Hello" },
    at: 1,
    busy: false,
    unread: false,
    can: { message: true },
    ...change,
  }) as RosterRow;

test("a reply that lands after the first roster is told once, and what was there before is not", () => {
  const news = new RosterNews();
  const old = row("ada", { unread: true });
  assert.deepEqual(news.hear([old], heard, words, say), [], "already there at the first roster");
  const fresh = row("ada", { unread: true, at: 2, subtitle: { kind: "message", text: "Done" } });
  const [note, ...more] = news.hear([fresh], heard, words, say);
  assert.equal(more.length, 0);
  assert.equal(note?.body, "Done");
  assert.equal(note?.eventId, "reply:2");
  assert.deepEqual(news.hear([fresh], heard, words, say), [], "the same reply is no news again");
  const part: Partial<RosterRow> = { at: 3, subtitle: { kind: "message", text: "Half a" } };
  const stopped = row("ada", { ...part, unread: true, stopped: true });
  assert.deepEqual(news.hear([stopped], heard, words, say), [], "nor is a reply a person stopped");
});

test("hidden content keeps a reply's words off the tray and the note, and a Bot turned off is quiet", () => {
  const hidden = { ...heard, hideContent: true };
  const fresh = row("ada", { unread: true, at: 2 });
  const [item] = desktopAttention([fresh], null, hidden, words, say).unread;
  assert.equal(item?.line, "notifications.note.replied");
  const news = new RosterNews();
  news.hear([row("ada", {})], hidden, words, say);
  assert.equal(news.hear([fresh], hidden, words, say)[0]?.body, "notifications.note.replied");
  const off = { ...heard, bots: { default: "all" as const, bots: { ada: "off" as const } } };
  assert.deepEqual(news.hear([row("ada", { unread: true, at: 3 })], off, words, say), []);
});

test("a Bot whose question the person put off is not counted until it is back", () => {
  const asks = row("ada", { face: "waiting" });
  assert.equal(desktopAttention([asks], null, heard, words, say).waiting.length, 1);
  const off = new Set(["ada"]);
  assert.deepEqual(desktopAttention([asks], null, heard, words, say, off).waiting, []);
});

test("a decision that starts waiting offers its recommendation and one other option", () => {
  const view = (id: string) =>
    ({
      id,
      kind: "escalation",
      bot: "ada",
      title: "Renew?",
      recommendation: "1",
      options: [
        { id: "1", label: "Renew" },
        { id: "2", label: "Move" },
        { id: "3", label: "Wait" },
      ],
    }) as unknown as DecisionView;
  const news = new DecisionNews();
  assert.deepEqual(
    news.hear([view("a")], heard, () => "Ada", say),
    [],
  );
  const notes = news.hear([view("a"), view("b")], heard, () => "Ada", say);
  assert.equal(notes.length, 1);
  assert.deepEqual("decision" in notes[0]! && notes[0].decision, {
    id: "b",
    actions: [
      { id: "1", label: "Renew" },
      { id: "2", label: "Move" },
    ],
  });
});

test("a note about an action only an owner may allow has no answer buttons", () => {
  const action = { name: "abilities.pluginInstall", input: { name: "x" } };
  const held = {
    id: "held",
    kind: "escalation",
    bot: "ada",
    title: "Install it?",
    recommendation: null,
    options: [
      { id: "allow", label: "Allow once" },
      { id: "decline", label: "Don't allow" },
    ],
    data: { forOwner: true, action },
  } as unknown as DecisionView;
  const news = new DecisionNews();
  news.hear([], heard, () => "Ada", say);
  const [note] = news.hear([held], heard, () => "Ada", say);
  assert.deepEqual(note && "decision" in note && note.decision, { id: "held", actions: [] });
});
