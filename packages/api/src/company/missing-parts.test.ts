import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";

import type { ChatEvent, HistoryItem } from "../schemas/chat";
import { attachMissingParts, MissingPartsDesk, type MissingPartsSources } from "./missing-parts";

let store: TestDatabase;
let states: Awaited<ReturnType<MissingPartsSources["connections"]>>;
let memory: boolean | null;
let desk: MissingPartsDesk;
beforeEach(() => {
  store = createTestDatabase();
  states = [];
  memory = false;
  desk = new MissingPartsDesk({
    db: store.db,
    connections: async () => states,
    memoryMissed: () => memory,
  });
});
afterEach(() => store.close());

/** The parts the history names on a reply after its turn ended. */
async function reply(rowId: number) {
  await desk.look("ada", null, 0, rowId);
  const item: HistoryItem = {
    kind: "message",
    id: String(rowId),
    rowId,
    role: "assistant",
    text: "Done.",
    at: 1,
  };
  const [read] = await attachMissingParts(store.db, "ada", [item]);
  return read?.kind === "message" ? read.without?.map(({ name, why }) => [name, why]) : undefined;
}

test("a connection that is down marks one reply until it has answered again", async () => {
  states = [
    { name: "calendar", state: "down" },
    { name: "drive", state: "ok" },
    { name: "maps", state: "unknown" },
  ];
  assert.deepEqual(await reply(1), [["calendar", "failed"]]);
  assert.equal(await reply(2), undefined);
  states = [{ name: "calendar", state: "ok" }];
  assert.equal(await reply(3), undefined);
  states = [{ name: "calendar", state: "signIn" }];
  assert.deepEqual(await reply(4), [["calendar", "signIn"]]);
});

test("a silent memory is told once in an outage, also when a turn between asked nothing", async () => {
  memory = true;
  assert.deepEqual(await reply(1), [[null, "failed"]]);
  memory = null;
  assert.equal(await reply(2), undefined);
  memory = true;
  assert.equal(await reply(3), undefined);
});

test("every stream of a chat tells of the same end, and a reply that failed is not looked at", async () => {
  states = [{ name: "calendar", state: "down" }];
  const heard: number[] = [];
  desk.subscribe("ada", null, ({ rowId }) => heard.push(rowId));
  const end = (status: "complete" | "error", assistantRowId: number): ChatEvent[] => [
    { type: "turn.start", at: 1 },
    { type: "turn.end", status, text: "", assistantRowId },
  ];
  const streams = [desk.observeTurn("ada", null), desk.observeTurn("ada", null)];
  for (const event of [...end("error", 1), ...end("complete", 2)])
    for (const stream of streams) stream(event);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(heard, [2]);
});
