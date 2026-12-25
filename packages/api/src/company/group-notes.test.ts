import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { openShared } from "./shared";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub, ROOM_SOURCE } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { testGrant, testPerson } from "../access/access.fixtures";
import type { Context } from "../context";
import { roomMemberId } from "../live/group-live";
import { appRouter } from "../routers/index";
import { listAudit } from "./audit";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";

// A group's notes on a hub that keeps a room's settings as Hermes does: each write is an entry of
// the room's log, and the newest one stands.

let store: TestDatabase;
let hub: HermesHub;
let ada: string;
let bora: string;
let deniz: Context["session"];
let olga: Context["session"];

beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "/unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  [ada, bora] = [botIdOf(hub, "ada"), botIdOf(hub, "bora")];
  deniz = await testPerson(store.db, "deniz");
  olga = await testPerson(store.db, "olga");
  for (const bot of [ada, bora]) await testGrant(store.db, "deniz", bot, "share");
  await openShared(
    store.db,
    { kind: "person", id: "deniz" },
    { id: "g-1", kind: "group", createdBy: "deniz", botIds: [ada, bora], people: [] },
  );
  const seat = (id: string, name: string) => ({
    member_id: roomMemberId(id),
    profile: name,
    handle: name,
  });
  const log: { seq: number; payload: Record<string, unknown> }[] = [];
  Object.assign(hub.bot("default"), {
    subscribe: () => () => undefined,
    call: async (method: string, params: Record<string, unknown>) => {
      if (method === "groups.state")
        return {
          room: {
            room_id: "g-1",
            name: "Plans",
            members: [seat(ada, "ada"), seat(bora, "bora")],
            created_at: 1,
          },
          context: log.at(-1)?.payload ?? { purpose: "", notes: "", routing: "everyone" },
        };
      if (method === "groups.context") {
        const seq = log.length + 1;
        const { purpose, notes, routing, lead_member_id } = params;
        log.push({ seq, payload: { purpose, notes, routing, lead_member_id } });
        return { context: { routing, lead_member_id }, event: { seq } };
      }
      if (method === "groups.log")
        return {
          events: log
            .filter(({ seq }) => seq > Number(params.since_seq))
            .map((entry) => ({
              ...entry,
              event_id: `e${entry.seq}`,
              kind: "room.context_set",
              actor: { kind: "system" },
              created_at: 1,
            })),
          cursor: log.length,
          latest_seq: log.length,
          has_more: false,
        };
      throw new Error(method);
    },
  });
  Object.assign(hub.bot("ada"), {
    call: async () => ({
      sessions: [{ id: "seat-ada", title: "Group: g-1", source: ROOM_SOURCE }],
    }),
  });
});
afterEach(() => store.close());

const base = () => ({ db: store.db, trustedOrigins: [], hermes: async () => hub });
const as = (session: Context["session"]) => ({
  context: { ...base(), session } satisfies Context,
});
/** A Bot in a turn nobody stands behind, as a group's always is. */
const inSession = (session: string) => ({
  context: { ...base(), session: null, bot: { profile: ada, person: null, session } },
});
const code = (wanted: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === wanted;
const input = { groupId: "g-1" };

test("people change the notes on the text they read, and the last change can be undone", async () => {
  const empty = await call(appRouter.groups.notes, input, as(deniz));
  assert.deepEqual([empty.text, empty.change], ["", null]);
  const first = await call(
    appRouter.groups.saveNotes,
    { ...input, version: empty.version, text: "Friday" },
    as(deniz),
  );
  assert.equal(first.change?.name, "deniz");
  await assert.rejects(
    call(
      appRouter.groups.saveNotes,
      { ...input, version: empty.version, text: "Monday" },
      as(deniz),
    ),
    code("CONFLICT"),
  );
  await assert.rejects(
    call(
      appRouter.groups.saveNotes,
      { ...input, version: first.version, text: "x".repeat(5000) },
      as(deniz),
    ),
    code("PAYLOAD_TOO_LARGE"),
  );
  const second = await call(
    appRouter.groups.saveNotes,
    { ...input, version: first.version, text: "Monday" },
    as(deniz),
  );
  const back = await call(
    appRouter.groups.undoNotes,
    { ...input, version: second.version },
    as(deniz),
  );
  assert.deepEqual([back.text, back.change?.undid], ["Friday", true]);
  const { entries } = await listAudit(store.db, { limit: 5, subjects: ["groupNotes"] });
  assert.equal(entries.length, 3);
  assert.ok(!JSON.stringify(entries).includes("Friday"), "the log holds no word of the notes");
});

test("a member writes the notes from its own seat, and from no other session", async () => {
  const { version } = await call(appRouter.groups.notes, input, inSession("seat-ada"));
  const saved = await call(
    appRouter.groups.saveNotes,
    { ...input, version, text: "Decided: Friday" },
    inSession("seat-ada"),
  );
  assert.deepEqual([saved.change?.kind, saved.change?.id], ["bot", ada]);
  const change = { ...input, version: saved.version, text: "Monday" };
  await assert.rejects(
    call(appRouter.groups.saveNotes, change, inSession("another")),
    code("FORBIDDEN"),
  );
  await assert.rejects(call(appRouter.groups.saveNotes, change, as(olga)), code("NOT_FOUND"));
});
