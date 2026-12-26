import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import { audienceOf } from "@novogent/auth/shared-conversations";
import { groupHold } from "@novogent/db/schema/shared";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub, ROOM_SOURCE } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { testGrant, testPerson } from "../access/access.fixtures";
import type { Context } from "../context";
import { groupLive, roomMemberId } from "../live/group-live";
import { appRouter } from "../routers/index";
import { MARKED_UNREAD } from "../schemas/seen";
import { KEPT_APART_CONFIG } from "./apart.fixtures";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { seenDesk } from "./seen";
import { openShared } from "./shared";

// Deniz and Ece with ada and bora in one group, on a hub that keeps the room's log as Hermes does.

const READERS = audienceOf(["deniz", "ece"]);

let store: TestDatabase;
let hub: HermesHub;
let root: string;
let ada: string;
let bora: string;
let deniz: Context["session"];
let log: Record<string, unknown>[];
let running: string | null;
let starting: boolean;
let corrected: { method: string; text: string }[];

const post = (kind: string, id: string, payload: Record<string, unknown>) =>
  log.push({
    seq: log.length + 1,
    event_id: id,
    kind,
    actor: { kind: "user" },
    payload,
    created_at: log.length + 1,
  });

beforeEach(async () => {
  store = createTestDatabase();
  root = await mkdtemp(join(tmpdir(), "novogent-turns-"));
  hub = new HermesHub({ install: { home: root, agentDir: root, bin: "/usr/bin/true" } });
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  [ada, bora] = [botIdOf(hub, "ada"), botIdOf(hub, "bora")];
  [log, running, starting, corrected] = [[], null, false, []];
  hub.api.request = async (_method, _path, { schema }) =>
    schema.parse({
      ...KEPT_APART_CONFIG,
      profiles: [{ name: "default", is_default: true, path: root }],
    });
  deniz = await testPerson(store.db, "deniz");
  await testPerson(store.db, "ece");
  for (const who of ["deniz", "ece"])
    for (const bot of [ada, bora]) await testGrant(store.db, who, bot, "share");
  await openShared(
    store.db,
    { kind: "person", id: "deniz" },
    { id: "g-1", kind: "group", createdBy: "deniz", botIds: [ada, bora], people: ["ece"] },
  );
  const seat = (id: string, name: string) => ({
    member_id: roomMemberId(id),
    profile: name,
    handle: name,
  });
  Object.assign(hub.bot("default"), {
    subscribe: () => () => undefined,
    call: async (method: string, params: Record<string, unknown>) => {
      switch (method) {
        case "groups.state":
          return {
            room: {
              room_id: "g-1",
              name: "Plans",
              members: [seat(ada, "ada"), seat(bora, "bora")],
              created_at: 1,
              latest_seq: log.length,
              authority_gateway_id: `install:${"a".repeat(32)}`,
              authority_epoch: 1,
            },
            driver_status: {
              working: running !== null,
              member_activity: running
                ? [{ member_id: roomMemberId(running), status: "running" }]
                : [],
            },
          };
        case "groups.log":
          return {
            events: log.filter(({ seq }) => Number(seq) > Number(params.since_seq)),
            cursor: log.length,
            latest_seq: log.length,
            has_more: false,
          };
        case "groups.send":
          post(
            "message.user",
            `sent-${String(params.event_id)}`,
            params.payload as Record<string, unknown>,
          );
          return { event: { seq: log.length } };
        default:
          throw new Error(method);
      }
    },
  });
  Object.assign(hub.bot("ada"), {
    subscribe: () => () => undefined,
    call: async (method: string, params: Record<string, unknown>) => {
      if (method === "session.list")
        return { sessions: [{ id: "seat-ada", title: "Group: g-1", source: ROOM_SOURCE }] };
      if (method === "session.resume")
        return {
          session_id: "live-ada",
          running: running === ada && !starting,
          execution_generation: 1,
        };
      corrected.push({ method, text: String(params.text) });
      return { status: method === "session.steer" ? "queued" : "redirected", text: params.text };
    },
  });
});
afterEach(async () => {
  // The group is read again on its own; that must be over before the database closes.
  const live = groupLive(hub, "g-1", as(deniz).context);
  await live.refresh();
  live.close();
  store.close();
  await rm(root, { recursive: true, force: true });
});

const as = (session: Context["session"]) => ({
  context: {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: async () => hub,
  } satisfies Context,
});
const code = (wanted: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === wanted;
const send = (id: string, text: string) =>
  call(appRouter.groups.send, { groupId: "g-1", id, text, audience: READERS }, as(deniz));
const items = async () =>
  (await call(appRouter.groups.history, { groupId: "g-1" }, as(deniz))).items;
const holds = async () =>
  JSON.parse(await readFile(join(root, "novogent", "group-holds.json"), "utf8")).rooms;

test("a message naming only a person asks no Bot, marks the group for them and reaches the Bots later", async () => {
  await send("message-0001", "@ece can you check the hall?");
  assert.equal(log.length, 0, "Hermes was asked nothing");
  const [said] = await items();
  assert.ok(said?.kind === "said");
  assert.deepEqual([said.people, said.unasked], [[{ id: "ece", name: "ece" }], true]);
  assert.equal((await seenDesk(store.db).all("ece"))["group/g-1"], MARKED_UNREAD);
  assert.equal((await seenDesk(store.db).all("deniz"))["group/g-1"], undefined);

  await send("message-0002", "@ada book it");
  await send("message-0003", "@ada and the food");
  const texts = log.map(({ payload }) => String(Reflect.get(Object(payload), "text")));
  assert.match(
    texts[0] ?? "",
    /- deniz: ece can you check the hall\?[\s\S]*\[deniz\] @ada book it$/,
  );
  assert.equal(texts[1], "[deniz] @ada and the food", "handed over once");
});

test("a quiet Bot stays out until a person names it", async () => {
  const input = { groupId: "g-1", botId: bora, hold: "quiet" as const };
  await call(appRouter.groups.hold, input, as(deniz));
  assert.deepEqual(await holds(), { "g-1": { bora: { quiet: 0 } } });
  await send("message-0001", "Who can help?");
  assert.deepEqual(await holds(), { "g-1": { bora: { quiet: 0 } } });
  await send("message-0002", "@bora and you?");
  assert.deepEqual(await holds(), {});
  const notes = (await items()).flatMap((item) => (item.kind === "note" ? [item.note] : []));
  assert.deepEqual(notes, ["quieted", "unquieted"]);
});

test("a stop cuts one Bot's running turn and is said once its turn ended", async () => {
  const stop = { groupId: "g-1", botId: ada, hold: "stop" as const };
  await assert.rejects(call(appRouter.groups.hold, stop, as(deniz)), code("TURN_MOVED"));
  assert.equal((await store.db.select().from(groupHold)).length, 0);

  running = ada;
  await call(appRouter.groups.hold, stop, as(deniz));
  assert.equal(corrected[0]?.method, "session.redirect");
  assert.deepEqual(Object.keys((await holds())["g-1"].ada), ["stop"]);
  assert.deepEqual(await items(), [], "not said before Hermes ended the turn");

  running = null;
  post("turn.settled", "settled-1", {
    member_id: roomMemberId(ada),
    discussion_event_id: "d1",
    task_id: "t1",
    passed: true,
  });
  const [note] = await items();
  assert.ok(note?.kind === "note");
  assert.deepEqual([note.note, note.botId, note.by?.name], ["memberStopped", ada, "deniz"]);
  assert.deepEqual(await holds(), {});
});

test("a stop of a turn that only just starts holds it back", async () => {
  [running, starting] = [ada, true];
  await call(
    appRouter.groups.hold,
    { groupId: "g-1", botId: ada, hold: "stop" as const },
    as(deniz),
  );
  assert.deepEqual(corrected, []);
  assert.deepEqual(Object.keys((await holds())["g-1"].ada), ["stop"]);
});

test("a message joins a Bot's running turn, and nothing is kept once the turn is over", async () => {
  const tell = (id: string) =>
    call(
      appRouter.groups.tell,
      { groupId: "g-1", botId: ada, id, text: "Friday", audience: READERS },
      as(deniz),
    );
  running = ada;
  await tell("message-0001");
  assert.deepEqual(corrected, [{ method: "session.steer", text: "[deniz] Friday" }]);
  running = null;
  await assert.rejects(tell("message-0002"), code("TURN_MOVED"));
  const said = (await items()).flatMap((item) => (item.kind === "said" ? [item.joined] : []));
  assert.deepEqual(said, [ada]);
});
