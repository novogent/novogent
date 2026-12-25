import assert from "node:assert/strict";
import { test } from "node:test";

import { accountNameTaken, arrangeApps, hostedAccountName, toolGroups } from "./hosted.ts";

const app = (slug: string, name: string, description = "") => ({
  slug,
  name,
  description,
  category: "Work",
});

test("a connected app leads, the best known follow, and a search reads names and descriptions", () => {
  const apps = [
    app("airtable", "Airtable", "Read and edit bases"),
    app("notion", "Notion", "Search pages"),
    app("zoho", "Zoho"),
    app("gmail", "Gmail", "Read and send email"),
  ];
  const account = {
    id: "c1",
    app: "zoho",
    state: "active" as const,
    label: "team",
    name: null,
    connectedAt: "2026-10-01T09:00:00Z",
  };
  const names = (query: string) =>
    arrangeApps(apps, [account], query, "en").map(({ slug }) => slug);
  assert.deepEqual(names(""), ["zoho", "gmail", "notion", "airtable"]);
  assert.deepEqual(names("EMAİL"), ["gmail"]);
  assert.deepEqual(names("outlook"), []);
});

test("a typed account name becomes one Hermes takes, and one with no such letter is refused", () => {
  assert.equal(hostedAccountName("  İş Postası "), "is-postasi");
  assert.equal(hostedAccountName(`${"a".repeat(31)} mail`), "a".repeat(31));
  assert.equal(hostedAccountName("???"), null);
});

test("a second account cannot take a connected account's name, but an unfinished one starts again", () => {
  const named = (name: string, state: "active" | "ended" | "waiting") => ({
    id: name,
    app: "gmail",
    state,
    label: "office@example.test",
    name,
    connectedAt: "2026-10-01T09:00:00Z",
  });
  const accounts = [named("work", "active"), named("old", "ended"), named("begun", "waiting")];
  assert.equal(accountNameTaken(accounts, "work"), true);
  assert.equal(accountNameTaken(accounts, "old"), true);
  assert.equal(accountNameTaken(accounts, "begun"), false);
  assert.equal(accountNameTaken(accounts, "home"), false);
});

test("a tool Hermes could not classify is listed as one that may change things", () => {
  const tool = (name: string, does: "read" | "unclassified") => ({ name, description: "", does });
  assert.deepEqual(
    toolGroups([tool("Run", "unclassified"), tool("Find", "read")]).map(({ does }) => does),
    ["read", "maybe"],
  );
});
