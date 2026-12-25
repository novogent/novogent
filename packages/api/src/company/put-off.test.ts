import assert from "node:assert/strict";
import { test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase } from "@novogent/db/testing";

import { awayUntil, putOffItemSchema, REMOVED_UNTIL, returnsAt } from "../schemas/put-off";
import { PutOffDesk, PutOffTimeRefused } from "./put-off";

// What a person puts off for themselves: whose list changes, and what brings an item back.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

test("one person's put-off leaves everybody else's list alone, and a time out of range is refused", async (t) => {
  const store = createTestDatabase();
  t.after(() => store.close());
  await store.db.insert(user).values([
    { id: "user-1", name: "Deniz", email: "deniz@example.test" },
    { id: "user-2", name: "Mert", email: "mert@example.test" },
  ]);
  const at = Date.UTC(2026, 11, 2, 7, 0);
  const desk = new PutOffDesk(store.db, () => at);
  const heard: string[] = [];
  desk.subscribe((userId) => heard.push(userId));
  const item = "decision:d1";
  const saved = await desk.set("user-1", { item, until: at + HOUR, mark: "" });
  assert.deepEqual(await desk.list("user-1"), [saved]);
  assert.deepEqual(await desk.list("user-2"), []);
  await desk.set("user-1", { item, until: at + DAY, mark: "" });
  assert.equal((await desk.list("user-1"))[0]?.until, at + DAY, "a later time replaces the first");

  await assert.rejects(desk.set("user-1", { item, until: at, mark: "" }), PutOffTimeRefused);
  await assert.rejects(
    desk.set("user-1", { item, until: at + 40 * DAY, mark: "" }),
    PutOffTimeRefused,
  );
  await desk.remove("user-1", item);
  assert.deepEqual(await desk.list("user-1"), []);
  assert.deepEqual(heard, ["user-1", "user-1", "user-1"]);
  assert.equal(putOffItemSchema.safeParse("raised:c1").success, false);

  const gone = await desk.set("user-1", { item, until: REMOVED_UNTIL, mark: "" });
  assert.deepEqual(await desk.list("user-1"), [gone], "removed for good keeps its record");
});

test("an item is back at its time, a day before its deadline, or once it asks something new", () => {
  const since = 0;
  const off = { item: "card:t-1", until: 5 * DAY, mark: "question:1", since };
  const same = { mark: "question:1", deadline: null };
  assert.equal(awayUntil(off, same, DAY), 5 * DAY);
  assert.equal(awayUntil(off, same, 5 * DAY), null);
  assert.equal(awayUntil(off, { ...same, mark: "failed:9" }, DAY), null);
  assert.equal(awayUntil(undefined, same, DAY), null);
  const removed = { ...off, until: REMOVED_UNTIL };
  assert.equal(awayUntil(removed, { ...same, deadline: 3 * DAY }, 90 * DAY), REMOVED_UNTIL);
  assert.equal(awayUntil(removed, { ...same, mark: "failed:9" }, DAY), null, "it asks anew");
  assert.equal(returnsAt(off, 3 * DAY), 2 * DAY);
  assert.equal(returnsAt(off, 6 * HOUR), 6 * HOUR, "put off within the last day");
  assert.equal(returnsAt({ until: 9 * DAY, since: 8 * DAY }, 3 * DAY), 9 * DAY, "already overdue");
});
