import assert from "node:assert/strict";
import { test } from "node:test";

import { templates } from "@novogent/hermes";

import { holdsKey } from "./keys";
import { findPrivate, withoutPrivate } from "./private-details";

const KEY = `sk-${"a1b2".repeat(6)}`;
const known = { people: ["Ayla Demir"], customers: ["Kuzey Market"] };

const manifest = {
  path: "distribution.yaml",
  content: JSON.stringify({ name: "ada", version: "1.0.0", description: "Books for Kuzey Market" }),
};
const files = [
  manifest,
  {
    path: "SOUL.md",
    content:
      `You keep the books. The key is api_key: ${KEY} for now.\n` +
      "Write to books@kuzey.com.tr or call 0532 123 45 67. Files are in /Users/ayla/Books.\n" +
      "password: ask Ayla",
  },
  {
    path: "skills/ledger/SKILL.md",
    content:
      "---\nname: ledger\ndescription: books@kuzey.com.tr gets the ledger\n---\nAdd every line.\n",
  },
  {
    path: "cron/jobs.json",
    content: JSON.stringify({
      jobs: [{ id: "a1", name: "Send", prompt: 'Mail "books@kuzey.com.tr" at 9.' }],
    }),
  },
];

test("every find is shown once in its place, and a real key only by its start", () => {
  const finds = findPrivate(files, known);
  assert.deepEqual(
    finds.map(({ kind, text, place, times }) => [kind, text, place, times]),
    [
      ["customer", "Kuzey Market", "about", 1],
      ["key", "sk-a•••", "instructions", 1],
      ["email", "books@kuzey.com.tr", "instructions", 3],
      ["phone", "0532 123 45 67", "instructions", 1],
      ["path", "/Users/ayla/Books", "instructions", 1],
      ["looksLikeKey", "ask Ayla", "instructions", 1],
      ["name", "Ayla", "instructions", 1],
    ],
  );
  assert.ok(!JSON.stringify(finds).includes(KEY));
  assert.equal(finds.find(({ kind }) => kind === "phone")?.before.includes("api_key"), false);
  assert.deepEqual(
    findPrivate([manifest, { path: "SOUL.md", content: "Mail me@example.com, icon@2x.png." }], {
      people: [],
      customers: [],
    }),
    [],
  );
});

test("the copy holds the chosen words, still reads as a template, and leaves the files alone", () => {
  const before = JSON.stringify(files);
  const finds = findPrivate(files, known);
  const choices = finds.map(({ id, kind }) => ({
    id,
    replacement: kind === "looksLikeKey" || kind === "name" ? null : `[${kind}]`,
  }));
  const copy = withoutPrivate(files, known, choices);
  assert.ok(copy);
  const text = JSON.stringify(copy.files);
  for (const gone of [KEY, "books@kuzey", "0532", "/Users/", "Kuzey Market"])
    assert.ok(!text.includes(gone), gone);
  assert.ok(text.includes("password: ask Ayla"));
  assert.deepEqual(copy.replaced, [
    { kind: "key", count: 1 },
    { kind: "email", count: 1 },
    { kind: "phone", count: 1 },
    { kind: "path", count: 1 },
    { kind: "customer", count: 1 },
  ]);
  const template = templates.readTemplate(copy.files);
  assert.equal(template.skills[0]?.description, "[email] gets the ledger");
  assert.equal(template.routines[0]?.prompt, 'Mail "[email]" at 9.');
  assert.equal(JSON.stringify(files), before);
});

test("nothing leaves with a find nobody chose about, or with a key", () => {
  const finds = findPrivate(files, known);
  const all = finds.map(({ id }) => ({ id, replacement: "[x]" }));
  assert.equal(withoutPrivate(files, known, all.slice(1)), null);
  const key = finds.find(({ kind }) => kind === "key")?.id;
  const kept = all.map((each) => (each.id === key ? { ...each, replacement: null } : each));
  assert.equal(withoutPrivate(files, known, kept), null);
  const moved = all.map((each) => (each.id === key ? { ...each, replacement: KEY } : each));
  assert.equal(withoutPrivate(files, known, moved), null);
});

test("a sentence about a password is no key", () => {
  assert.equal(holdsKey("password: ask Ayla"), false);
  assert.equal(holdsKey("API_KEY=placeholder"), false);
  assert.equal(holdsKey(`token: ${"x7".repeat(12)}`), true);
  assert.equal(holdsKey("https://books:placeholder@example.test"), true);
  assert.equal(holdsKey(`use sk-${"proj-x7".repeat(5)}`), true);
  assert.equal(holdsKey(`use prod-AKIA${"IOSFODNN7EXAMPLE"}`), true);
  // A stranger's template is read with the same patterns.
  const begun = performance.now();
  for (const run of ["sk-", "-eyJaaaaaaaaaa"]) assert.equal(holdsKey(run.repeat(60_000)), false);
  assert.ok(performance.now() - begun < 1000);
});
