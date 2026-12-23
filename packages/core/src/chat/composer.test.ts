import assert from "node:assert/strict";
import { test } from "node:test";

import { questionsReady, toggleChoice } from "./asks.ts";
import { checkAttachments, MAX_ATTACHMENT_BYTES } from "./attachments.ts";
import {
  draftStore,
  quoteInDraft,
  syncedDrafts,
  withoutMentions,
  type DraftAccount,
} from "./drafts.ts";
import { paletteItems, paletteQuery, parseSlash } from "./slash.ts";

test("a slash command needs a name; a path is a message", () => {
  assert.deepEqual(parseSlash("/goal Ship the report"), { name: "goal", arg: "Ship the report" });
  assert.deepEqual(parseSlash("/stop"), { name: "stop", arg: "" });
  assert.equal(parseSlash("/etc/hosts is wrong"), null);
  assert.equal(parseSlash("/"), null);
  assert.equal(parseSlash("hello /goal"), null);
  assert.equal(paletteQuery("/go"), "go");
  assert.equal(paletteQuery("/goal now"), null);
});

test("the palette lists the chat's own commands first, then matches by name", () => {
  const hermes = [{ name: "compress", description: "Compress", takesArgument: false }];
  assert.deepEqual(
    paletteItems("", hermes).map((item) => item.name),
    ["goal", "btw", "background", "stop", "model", "compress"],
  );
  assert.deepEqual(
    paletteItems("o", hermes).map((item) => item.name),
    ["goal", "background", "stop", "model", "compress"],
  );
  assert.equal(paletteItems("model", hermes)[0]?.takesArgument, false, "/model opens the sheet");
});

test("attachments are refused when empty, too large or one too many", () => {
  const file = (name: string, size: number) => ({ name, size });
  const { accepted, refused } = checkAttachments(
    [file("a", 1), file("b", 0), file("c", MAX_ATTACHMENT_BYTES + 1), file("d", 1)],
    9,
  );
  assert.deepEqual(
    accepted.map((f) => f.name),
    ["a"],
  );
  assert.deepEqual(
    refused.map((r) => [r.file.name, r.problem]),
    [
      ["b", "empty"],
      ["c", "tooLarge"],
      ["d", "tooMany"],
    ],
  );
});

test("a question form is ready once every question has an answer; multiple choice toggles", () => {
  const q = { id: "q", text: "Topics?", choices: ["Budget", "Hiring", "Roadmap"], multiple: true };
  assert.equal(questionsReady([q], {}), false);
  const one = toggleChoice(q, "", "Roadmap");
  const two = toggleChoice(q, one, "Budget");
  assert.equal(two, "Budget, Roadmap", "in the order the choices are offered");
  assert.equal(toggleChoice(q, two, "Budget"), "Roadmap");
  assert.equal(questionsReady([q], { q: two }), true);
});

test("drafts are kept per Bot, and storage that refuses reads as no draft", () => {
  const map = new Map<string, string>();
  const store = draftStore({
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  });
  store.write("ada", "half a thought");
  assert.equal(store.read("ada"), "half a thought");
  assert.equal(store.read("bora"), "");
  store.write("ada", "  ");
  assert.equal(map.size, 0, "an empty draft is removed");
  const broken = draftStore({
    getItem: () => {
      throw new Error("denied");
    },
    setItem: () => {
      throw new Error("denied");
    },
    removeItem: () => undefined,
  });
  assert.equal(broken.read("ada"), "");
  broken.write("ada", "x");
});

/** Two devices of one person over one account; `flush` stands in for the pause. */
function devices() {
  const rows = new Map<string, { text: string; version: number }>();
  let version = 0;
  const account: DraftAccount & { offline: boolean } = {
    offline: false,
    get: async (chat) => rows.get(chat) ?? null,
    save: async (chat, text) => {
      if (account.offline) throw new Error("offline");
      if (!text) return (rows.delete(chat), { version: null });
      rows.set(chat, { text, version: ++version });
      return { version };
    },
  };
  const device = () => {
    const map = new Map<string, string>();
    return syncedDrafts(
      {
        getItem: (k) => map.get(k) ?? null,
        setItem: (k, v) => void map.set(k, v),
        removeItem: (k) => void map.delete(k),
      },
      account,
      50,
    );
  };
  return { account, rows, phone: device(), desk: device() };
}
const settled = () => new Promise((done) => setImmediate(done));

test("a draft begun on one device goes on at the next, and is gone there once it was sent", async () => {
  const { phone, desk, rows } = devices();
  phone.write("ada", "half a");
  phone.flush();
  await settled();
  assert.equal(await desk.pull("ada"), "half a");
  assert.equal(desk.read("ada"), "half a");
  desk.write("ada", "half a thought");
  desk.flush();
  await settled();
  assert.equal(await phone.pull("ada"), "half a thought");
  phone.write("ada", "");
  phone.flush();
  await settled();
  assert.equal(rows.size, 0);
  assert.equal(await desk.pull("ada"), "");
  assert.equal(await desk.pull("ada"), null, "nothing new");
});

test("text the account does not have yet is never replaced by the account's", async () => {
  const { phone, desk, account, rows } = devices();
  phone.write("ada", "from the phone");
  phone.flush();
  await settled();
  account.offline = true;
  desk.write("ada", "written offline");
  desk.flush();
  await settled();
  account.offline = false;
  assert.equal(await desk.pull("ada"), null);
  assert.equal(rows.get("ada")?.text, "written offline");
  const typing = phone.pull("ada");
  phone.write("ada", "typed while it was asked");
  assert.equal(await typing, null);
  phone.write("ada", "x".repeat(51));
  phone.flush();
  await settled();
  assert.equal(rows.get("ada")?.text, "written offline", "too long for the account");
});

test("a quoted reply goes above the draft as a Markdown quote, cut to its start when long", () => {
  assert.equal(
    quoteInDraft("First line\n\nSecond", "my answer"),
    "> First line\n>\n> Second\n\nmy answer",
  );
  assert.ok(quoteInDraft("x".repeat(900), "").startsWith(`> ${"x".repeat(500)}…`));
});

test("words quoted in a group ask nobody again, and an address keeps its sign", () => {
  assert.equal(
    withoutMentions("@ada and (@bora), see a@example.com"),
    "ada and (bora), see a@example.com",
  );
});
