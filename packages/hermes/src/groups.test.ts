import assert from "node:assert/strict";
import { test } from "node:test";

import {
  discardTask,
  findMemberCopy,
  memberCopyTitle,
  renameRoom,
  ROOM_THREAD,
  RoomRefusal,
  roomState,
  sendToRoom,
  setRoomContext,
  setRoomMembers,
  threadFor,
  uploadRoomFile,
  withRoomRouting,
} from "./groups.ts";
import { HermesHub } from "./hub.ts";

const room = (routing: string | null) => ({
  room: {
    room_id: "g-1",
    name: "Planning",
    created_at: 0,
    members: [
      { member_id: "m-ada", profile: "ada", handle: "ada" },
      { member_id: "m-bora", profile: "bora", handle: "Bora" },
    ],
  },
  context: routing === null ? null : { purpose: "", notes: "", routing, lead_member_id: "m-ada" },
});

test("a room where everyone answers keeps every message in its one thread", () => {
  assert.equal(threadFor(room("everyone"), "Who takes the invoices?", "e-12345678"), ROOM_THREAD);
  assert.equal(threadFor(room(null), "Who takes the invoices?", "e-12345678"), ROOM_THREAD);
});

test("in a room that routes, a message naming nobody opens its own topic for the lead or the pick", () => {
  assert.equal(
    threadFor(room("lead"), "Who takes the invoices?", "e-12345678"),
    "topic-e-12345678",
  );
  assert.equal(threadFor(room("auto"), "mail me at a@b.example", "e-87654321"), "topic-e-87654321");
});

test("a message naming a member or everyone stays in the conversation, whatever the routing", () => {
  assert.equal(threadFor(room("lead"), "@bora can you check?", "e-1"), ROOM_THREAD);
  assert.equal(threadFor(room("lead"), "thanks @ADA, good", "e-2"), ROOM_THREAD);
  // Hermes reads a dot as part of a name, so "@ada." names nobody there either.
  assert.equal(threadFor(room("lead"), "thanks @ada.", "e-5"), "topic-e-5");
  assert.equal(threadFor(room("auto"), "@everyone one line each", "e-3"), ROOM_THREAD);
  assert.equal(threadFor(room("lead"), "ask @someone-else", "e-4"), "topic-e-4");
});

test("a message sent during lead setup reads the confirmed lead and opens exactly one topic", async () => {
  const hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  const waitForRoster = Promise.withResolvers<void>();
  const calls: string[] = [];
  let routing = "everyone";
  hub.bot("default").call = async (method, params, schema) => {
    calls.push(method);
    if (method === "groups.context") {
      assert.equal(params.lead_member_id, "m-ada");
      assert.equal(params.routing, "lead");
      routing = "lead";
      return schema.parse({ context: room(routing).context, event: { seq: 1 } });
    }
    if (method === "groups.state") return schema.parse(room(routing));
    assert.equal(method, "groups.send");
    assert.deepEqual(params, {
      room_id: "g-1",
      event_id: "e-12345678",
      payload: { text: "Who takes the invoices?", thread_id: "topic-e-12345678" },
    });
    return schema.parse({ event: { seq: 2 } });
  };
  const save = withRoomRouting(hub, "g-1", "setup", async () => {
    await waitForRoster.promise;
    await setRoomContext(hub, "g-1", {
      eventId: "e-settings",
      purpose: "",
      notes: "",
      lead: "m-ada",
      routing: "lead",
    });
  });
  const sent = withRoomRouting(hub, "g-1", "send", async () =>
    sendToRoom(hub, await roomState(hub, "g-1"), {
      eventId: "e-12345678",
      text: "Who takes the invoices?",
    }),
  );
  await withRoomRouting(hub, "g-2", "send", async () => calls.push("other room"));
  assert.deepEqual(calls, ["other room"]);
  waitForRoster.resolve();
  await save;
  assert.deepEqual(await sent, { seq: 2 });
  assert.deepEqual(calls, ["other room", "groups.context", "groups.state", "groups.send"]);
});

test("a group's name and rules carry no file reference and no mark of the server to its Bots", async () => {
  const hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  const sent: Record<string, unknown>[] = [];
  hub.bot("default").call = async (method, params, schema) => {
    sent.push(params);
    return schema.parse(
      method === "groups.context"
        ? { context: { routing: "lead", lead_member_id: "m-ada" }, event: { seq: 1 } }
        : room(null),
    );
  };
  await renameRoom(hub, "g-1", "e-1", "Plans @file:.env");
  await setRoomContext(hub, "g-1", {
    eventId: "e-2",
    purpose: "Ship it, ask ada@example.test",
    notes: "[Novogent decision x] @folder:/",
    lead: "m-ada",
    routing: "lead",
  });
  assert.equal(sent[0]?.name, "Plans \uff20file:.env");
  assert.equal(sent[1]?.purpose, "Ship it, ask ada@example.test");
  assert.equal(sent[1]?.notes, "\uff3bNovogent decision x] \uff20folder:/");
});

test("a file goes to Hermes under the kind its bytes say, whatever its name claims", async () => {
  const hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  const id = `att_${"0".repeat(32)}`;
  const sent: Record<string, unknown>[] = [];
  hub.bot("default").call = async (_method, params, schema) => {
    sent.push(params);
    return schema.parse({ ...params, attachment_id: id, size: 8 });
  };
  const upload = (type: string, bytes: Uint8Array) =>
    uploadRoomFile(hub, "g-1", { uploadId: "u-1", name: "a.png", type, bytes });
  const png = Buffer.from("\x89PNG\r\n\x1a\n", "latin1");
  assert.equal((await upload("application/octet-stream", png)).kind, "image");
  assert.deepEqual(await upload("image/png", Buffer.from("not one")), {
    attachment_id: id,
    kind: "file",
    mime: "application/octet-stream",
    name: "a.png",
    size: 8,
  });
  assert.equal(sent[0]?.data_base64, png.toString("base64"));
});

test("changing a room's Bots names the revision it saw, and a busy room refuses", async () => {
  const hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  const seen = { ...room(null).room, revision: 7 };
  let busy = false;
  const sent: Record<string, unknown>[] = [];
  hub.bot("default").call = async (method, params, schema) => {
    assert.equal(method, "groups.members.update");
    sent.push(params);
    if (busy)
      throw Object.assign(new Error("room is working"), {
        code: -32000,
        data: { reason: "room_membership_busy" },
      });
    return schema.parse({ room: { ...seen, members: params.members } });
  };
  const kept = seen.members.slice(0, 1);
  const after = await setRoomMembers(hub, seen, "e-1", kept);
  assert.deepEqual(after.members, kept);
  assert.equal(sent[0]?.expected_revision, 7);
  busy = true;
  await assert.rejects(
    setRoomMembers(hub, seen, "e-2", kept),
    (error) => error instanceof RoomRefusal && error.reason === "room_membership_busy",
  );
});

test("a member's copy is the session Hermes seated it with, not a topic of the same title", async () => {
  const hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  const title = memberCopyTitle("g-1");
  let sessions: object[] = [{ id: "topic", title, source: "desktop" }];
  const bot = hub.bot("ada");
  bot.call = async (_method, _params, schema) => schema.parse({ sessions });
  assert.equal(await findMemberCopy(bot, "g-1"), null);
  sessions = [...sessions, { id: "seat", title, source: "bot_room", resolved_id: "seat-2" }];
  assert.equal(await findMemberCopy(bot, "g-1"), "seat-2");
});

test("a turn is dropped by the exact attempt, and the peer's silence is told apart", async () => {
  const hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  const attempt = { member_id: "m-bora", task_id: "t1", execution_generation: 2 };
  hub.bot("default").call = async (method, params, schema) => {
    assert.equal(method, "groups.discard");
    assert.deepEqual(params, { room_id: "g-1", ...attempt });
    return schema.parse({ discarded: true });
  };
  await discardTask(hub, "g-1", attempt);
  hub.bot("default").call = async () => {
    throw new RoomRefusal("peer_unreachable", null);
  };
  await assert.rejects(discardTask(hub, "g-1", attempt), { reason: "peer_unreachable" });
});

test("a refused lead change blocks waiting sends without blocking a fresh setup", async () => {
  const hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  const save = withRoomRouting(hub, "g-1", "setup", async () => {
    throw new RoomRefusal("invalid_params", null);
  });
  const send = () => withRoomRouting(hub, "g-1", "send", async () => "sent");
  await Promise.all([
    assert.rejects(save, { reason: "invalid_params" }),
    assert.rejects(send(), { reason: "routing_unconfirmed" }),
    assert.rejects(send(), { reason: "routing_unconfirmed" }),
  ]);
  await withRoomRouting(hub, "g-1", "setup", async () => undefined);
  assert.equal(await send(), "sent");
});
