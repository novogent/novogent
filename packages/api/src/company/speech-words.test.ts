import assert from "node:assert/strict";
import { test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase } from "@novogent/db/testing";

import { keepSpeechWords, speechWordsOf } from "./speech-words";

test("a person's words are their own, and a word named twice stays once as last named", async (t) => {
  const store = createTestDatabase();
  t.after(() => store.close());
  const { db } = store;
  for (const id of ["u1", "u2"])
    await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
  await keepSpeechWords(db, "u1", [
    { word: "Bora", heardAs: null },
    { word: "Novogent", heardAs: "nova gent" },
    { word: "Bora", heardAs: "bura" },
  ]);
  assert.deepEqual(await speechWordsOf(db, "u1"), [
    { word: "Bora", heardAs: "bura" },
    { word: "Novogent", heardAs: "nova gent" },
  ]);
  assert.deepEqual(await speechWordsOf(db, "u2"), []);
  await keepSpeechWords(db, "u1", []);
  assert.deepEqual(await speechWordsOf(db, "u1"), []);
});
