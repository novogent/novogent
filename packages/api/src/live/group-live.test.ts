import assert from "node:assert/strict";
import { test } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub, type groups } from "@novogent/hermes";

import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { activeMembers, readEntries, roomMemberId, toGroupInfo, toGroupStatus } from "./group-live";

test("the roster, lead, pending work and history keep the original Bot after its profile is reused", async (t) => {
  const store = createTestDatabase();
  t.after(() => store.close());
  const hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  const names = ["default", "ada", "bora"];
  await bindTestProfiles(store.db, hub, names);
  const ada = botIdOf(hub, "ada");
  const bora = botIdOf(hub, "bora");
  const member = { member_id: roomMemberId(ada), profile: "ada", handle: "ada" };
  const other = { member_id: roomMemberId(bora), profile: "bora", handle: "bora" };
  const room: groups.HermesRoom = {
    room_id: "g-1",
    name: "Team",
    created_at: 0,
    members: [member, other],
  };
  assert.match(member.member_id, /^[A-Za-z0-9][A-Za-z0-9._:-]*$/);
  assert.equal(await activeMembers(hub, room), true);
  for (const invalid of [
    { ...member, member_id: "ada" },
    { ...member, profile: "bora" },
    {
      ...member,
      target: {
        kind: "peer" as const,
        profile: "ada",
        peer_id: "another",
        installation_id: "install:" + "1".repeat(32),
        capability_digest: "2".repeat(64),
      },
    },
  ]) {
    assert.equal(await activeMembers(hub, { ...room, members: [invalid, other] }), false);
  }
  const status = toGroupStatus({
    room,
    context: { routing: "lead", purpose: "", notes: "", lead_member_id: member.member_id },
    driver_status: {
      working: true,
      member_activity: [{ member_id: other.member_id, status: "running" }],
      pending_actions: [
        { kind: "approval", member_id: member.member_id, request_id: "a" },
        { kind: "retry", member_id: other.member_id, task_id: "t" },
      ],
    },
  });
  assert.equal(status.settings.lead, ada);
  assert.equal(status.activity[0]?.botId, bora);
  assert.equal(status.approvals[0]?.botId, ada);
  assert.equal(status.retries[0]?.botId, bora);
  await bindTestProfiles(store.db, hub, ["default", "bora"]);
  await bindTestProfiles(store.db, hub, names);
  assert.notEqual(botIdOf(hub, "ada"), ada);
  assert.equal(await activeMembers(hub, room), false);
  assert.deepEqual(
    toGroupInfo(room).members.map((each) => each.botId),
    [ada, bora],
  );
  const [reply] = readEntries(
    [
      {
        event_id: "reply",
        seq: 1,
        kind: "message.member",
        actor: { kind: "member" },
        created_at: 0,
        payload: { member_id: member.member_id, text: "Ready." },
      },
    ],
    room,
  );
  assert.equal(reply?.item.kind, "reply");
  assert.equal(reply.item.botId, ada);

  const event = (seq: number, kind: string, payload: Record<string, unknown>) => ({
    event_id: `e${seq}`,
    seq,
    kind,
    actor: { kind: "gateway" },
    created_at: 0,
    payload,
  });
  const settled = (seq: number, member_id: string, task_id: string, passed: boolean) =>
    event(seq, "turn.settled", { member_id, task_id, passed, discussion_event_id: "d1" });
  const notes = readEntries(
    [
      event(2, "room.assignment", {
        task_id: "t1",
        lead_member_id: member.member_id,
        member_ids: [other.member_id],
      }),
      settled(3, member.member_id, "t1", true),
      settled(4, other.member_id, "t2", true),
      settled(5, member.member_id, "t3", false),
      event(6, "room.activity", { status: "settled", discussion_event_id: "d1" }),
    ],
    room,
  ).flatMap(({ item }) => (item.kind === "note" ? [[item.note, item.botId]] : []));
  assert.deepEqual(notes, [
    ["assigned", ada],
    ["passed", bora],
    ["ended", undefined],
  ]);
});
