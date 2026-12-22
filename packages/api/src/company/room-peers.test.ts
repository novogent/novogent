import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";

import { groups } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import { roomMemberId } from "../live/group-live";
import { enrollmentFixture } from "./enrollment.fixtures";
import { roomAction, roomResult } from "./room-actions";
import { createCompanyRoom, revokeRoomPeers, verifyRoomPeers, roomEligibility } from "./room-peers";

async function fixture(t: TestContext) {
  const { db, installations, connect, roster, second } = await enrollmentFixture(t);
  const source = { db, installations, hermes: installations.resolve };
  const hub = await installations.resolve();
  const installation = await installations.attachRemote(connect());
  const [a, b] = await roster();
  assert.ok(a && b && a.id !== b.id && a.profileName === b.profileName);
  const input = {
    roomId: "g-review",
    name: "Review",
    members: [a, b].map((bot, index) => ({
      botId: bot.id,
      profile: bot.profileName,
      memberId: roomMemberId(bot.id),
      name: bot.name,
      handle: "member-" + index,
    })),
  };
  const owner = "install:" + "a".repeat(32);
  const member = roomMemberId(b.id);
  const catalog: groups.PeerCatalog = {
    installation_id: "install:" + "b".repeat(32),
    protocol_versions: [2],
    link_modes: ["direct"],
    persistent_process: true,
    text: true,
    attachments: false,
    endpoint: { available: true, transport_security: "tls", url: "https://peer.example.test" },
    execution_policy: {
      version: 1,
      enabled_toolsets: ["bot_room"],
      target_profile: b.profileName,
      approval_mode: "manual",
      max_iterations: 5,
      policy_digest: "1".repeat(64),
    },
    catalog_digest: "2".repeat(64),
  };
  const caps = {
    protocol_version: 2,
    driver: true,
    persistent_process: true,
    max_log_limit: 500,
    seatable_profiles: ["default"],
    features: ["peer_renewal_horizon"],
  };
  const control = {
    created: 0,
    invited: 0,
    registered: 0,
    revoked: 0,
    disbanded: false,
    ready: false,
    loseReply: false,
    disbandDuringJoin: false,
    refuseStop: false,
    pendingStop: false,
    stopCalls: 0,
    waiting: false,
    unreachable: false,
    /** The peer never took its turn, and whether it answers when asked to drop it. */
    untaken: null as null | "answers" | "silent",
    supported: true,
  };
  const marker = randomUUID();
  let room: Record<string, unknown>;
  let lastGrant: string;
  second.bot(b.profileName).call = async (method, params, schema) => {
    assert.equal(params.profile, b.profileName);
    if (method === "groups.capabilities")
      return schema.parse({
        ...caps,
        authority_gateway_id: catalog.installation_id,
        methods: control.supported ? ["groups.peer.invite", "groups.peer.revoke"] : [],
        room_link: { enabled: true, profile: b.profileName, catalog, endpoint: catalog.endpoint },
      });
    if (method === "groups.peer.revoke") {
      assert.ok(control.disbanded && params.grant === lastGrant);
      control.revoked++;
      return schema.parse({ revoked: true });
    }
    assert.equal(method, "groups.peer.invite");
    const coordinates = {
      room_id: input.roomId,
      member_id: member,
      home_install_id: owner,
      authority_gateway_id: owner,
      authority_epoch: 3,
    };
    const ttl = 86400;
    assert.deepEqual(params, {
      ...coordinates,
      profile: b.profileName,
      ttl_seconds: ttl,
      status_ttl_seconds: 30 * ttl,
    });
    const now = Date.now() / 1000;
    const fields = {
      ...coordinates,
      version: 2,
      grant_id: randomUUID(),
      target_install_id: catalog.installation_id,
      target_profile: b.profileName,
      execution_policy_digest: catalog.execution_policy.policy_digest,
      permissions: ["approve", "dispatch", "status", "stop"],
      issued_at: now,
      expires_at: now + ttl,
      status_expires_at: now + 30 * ttl,
    };
    lastGrant =
      Buffer.from(JSON.stringify(fields)).toString("base64url") +
      "." +
      randomBytes(32).toString("base64url");
    control.invited++;
    return schema.parse({
      grant: lastGrant,
      target_profile: b.profileName,
      catalog,
      endpoint: catalog.endpoint,
    });
  };
  hub.bot(a.profileName).call = async (method, params, schema) => {
    if (method === "groups.capabilities")
      return schema.parse({
        ...caps,
        authority_gateway_id: owner,
        methods: ["groups.peer.register"],
        room_link: { enabled: false, reason: "api_server_required" },
      });
    assert.equal(params.room_id, input.roomId);
    if (method === "groups.create") {
      control.created++;
      room = {
        room_id: input.roomId,
        name: input.name,
        members: params.members,
        created_at: 1,
        authority_gateway_id: owner,
        authority_epoch: 3,
      };
      return schema.parse({ room });
    }
    if (method === "groups.state") {
      const status = control.ready ? "ready" : "needs_reauthorization";
      const route = { room_id: input.roomId, member_id: member, status };
      const working = control.waiting;
      control.waiting = false;
      return schema.parse({
        room: control.disbanded ? { ...room, disbanded_at: 5 } : room,
        driver_status: {
          working,
          peer_routes: [route],
          pending_actions: control.untaken
            ? [
                { kind: "retry", member_id: member, task_id: "t1", execution_generation: 2 },
                {
                  kind: "retry",
                  member_id: roomMemberId(a.id),
                  task_id: "t2",
                  execution_generation: 1,
                },
              ]
            : [],
        },
      });
    }
    if (method === "groups.discard") {
      assert.deepEqual(params, {
        room_id: input.roomId,
        member_id: member,
        task_id: "t1",
        execution_generation: 2,
      });
      if (control.untaken === "silent") throw new groups.RoomRefusal("peer_unreachable", null);
      control.untaken = null;
      return schema.parse({ discarded: true });
    }
    if (method === "groups.disband") {
      control.stopCalls++;
      if (control.untaken) throw new groups.RoomRefusal("room_stop_pending", null);
      if (control.pendingStop && control.stopCalls === 1) {
        control.waiting = true;
        throw new groups.RoomRefusal("room_stop_pending", null);
      }
      if (control.refuseStop) throw new Error(marker + lastGrant);
      control.disbanded = true;
      return schema.parse({
        tombstone: { room_id: input.roomId, disbanded_at: 5, idempotent: false },
      });
    }
    assert.equal(method, "groups.peer.register");
    if (control.unreachable) throw new groups.RoomRefusal("peer_unreachable", null);
    assert.ok(params.grant === lastGrant);
    assert.equal(params.member_id, member);
    assert.equal(params.target_url, catalog.endpoint.url);
    control.registered++;
    if (control.disbandDuringJoin) {
      control.disbanded = true;
      throw new Error(lastGrant);
    }
    control.ready = true;
    if (control.loseReply) throw new Error(lastGrant);
    return schema.parse({
      registered: true,
      mode: "direct",
      transport_security: "tls",
      target_install_id: catalog.installation_id,
      target_profile: b.profileName,
    });
  };
  return {
    control,
    catalog,
    installation,
    marker,
    preview: () => roomEligibility(source),
    other: b.id,
    create: () => createCompanyRoom(source, hub, input),
    verify: async () => verifyRoomPeers(source, hub, await groups.roomState(hub, input.roomId)),
    disband: async () =>
      revokeRoomPeers(source, hub, (await groups.roomState(hub, input.roomId)).room),
  };
}

test("two namesakes share one room and a lost registration reply never duplicates the grant", async (t) => {
  const { control, catalog, create, verify, disband, installation, marker } = await fixture(t);
  control.loseReply = true;
  const room = await create();
  assert.equal(room.members[0]?.target, undefined);
  assert.deepEqual(room.members[1]?.target, {
    kind: "peer",
    peer_id: installation,
    installation_id: catalog.installation_id,
    profile: "default",
    capability_digest: catalog.catalog_digest,
  });
  assert.ok(!JSON.stringify(room).includes("grant"));
  await verify();
  assert.equal(control.invited, 1);
  control.loseReply = false;
  control.ready = false;
  await verify();
  assert.equal(control.registered, 2);
  control.refuseStop = true;
  await assert.rejects(
    disband(),
    (error: unknown) =>
      error instanceof ORPCError &&
      error.code === "SERVICE_UNAVAILABLE" &&
      !error.cause &&
      !error.message.includes(marker),
  );
  assert.equal(control.disbanded, false);
  control.refuseStop = false;
  await disband();
  assert.equal(control.disbanded, true);
  assert.equal(control.revoked, 0);
});

test("unavailable capabilities and a foreign gateway block creation, changed pins block renewal", async (t) => {
  const { control, catalog, create, verify, preview, other } = await fixture(t);
  assert.deepEqual(await preview(), { unavailable: [], unsupported: [] });
  control.supported = false;
  assert.deepEqual(await preview(), { unavailable: [], unsupported: [other] });
  assert.equal(control.invited, 0);
  await assert.rejects(create(), { code: "PRECONDITION_FAILED" });
  control.supported = true;
  const original = catalog.installation_id;
  catalog.installation_id = "install:" + "c".repeat(32);
  await assert.rejects(create(), { code: "PRECONDITION_FAILED" });
  assert.equal(control.created, 0);
  catalog.installation_id = original;
  await create();
  catalog.catalog_digest = "3".repeat(64);
  await assert.rejects(verify(), { code: "CONFLICT" });
  assert.equal(control.invited, 1);
});

test("an explicit pending Stop lets the owner finish disbanding once work settles", async (t) => {
  const { create, control, disband } = await fixture(t);
  await create();
  control.pendingStop = true;
  await disband();
  assert.equal(control.stopCalls, 2);
  assert.equal(control.disbanded, true);
});

test("a turn its peer never took is dropped so the group ends, and a silent peer keeps the group", async (t) => {
  const { create, control, disband } = await fixture(t);
  await create();
  control.untaken = "silent";
  await assert.rejects(disband(), { code: "SERVICE_UNAVAILABLE", message: /does not answer/ });
  assert.equal(control.disbanded, false);
  control.untaken = "answers";
  await disband();
  assert.equal(control.disbanded, true);
});

test("a peer out of reach refuses a new group or its use without a word about deleting it", async (t) => {
  const { create, control, verify } = await fixture(t);
  control.unreachable = true;
  const plain = (error: unknown) =>
    error instanceof ORPCError &&
    error.code === "SERVICE_UNAVAILABLE" &&
    !/delete/i.test(error.message);
  await assert.rejects(create(), plain);
  await assert.rejects(verify(), plain);
});

test("only a confirmed disband revokes an invitation arriving after teardown", async (t) => {
  const { control, create } = await fixture(t);
  control.disbandDuringJoin = true;
  await assert.rejects(create(), { code: "NOT_FOUND" });
  assert.equal(control.revoked, 1);
  assert.equal(roomAction.safeParse({ op: "capabilities", profile: "other" }).success, false);
  assert.equal(roomResult.safeParse({ op: "revoke", grant: randomUUID() }).success, false);
});
