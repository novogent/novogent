import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";

import {
  createRoom,
  invitePeer,
  peerInviteSchema,
  peerScopeSchema,
  registerPeer,
  revokePeer,
  roomLinkCapabilities,
  RoomRefusal,
  roomState,
  type PeerCatalog,
  type PeerScope,
} from "./groups.ts";
import { HermesHub } from "./hub.ts";

const home = () =>
  new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
const authority = "install:" + "a".repeat(32);
const scope: PeerScope = {
  room_id: "g-review",
  member_id: "m:reviewer",
  home_install_id: authority,
  authority_gateway_id: authority,
  authority_epoch: 2,
  ttl_seconds: 3600,
  status_ttl_seconds: 86400,
};
const endpoint = {
  available: true,
  url: "https://member.example.test/p/ada",
  transport_security: "tls",
} as const;
const catalog: PeerCatalog = {
  installation_id: "install:" + "b".repeat(32),
  protocol_versions: [2],
  link_modes: ["direct"],
  persistent_process: true,
  text: true,
  attachments: false,
  execution_policy: {
    version: 1,
    target_profile: "ada",
    enabled_toolsets: ["bot_room"],
    approval_mode: "manual",
    max_iterations: 10,
    policy_digest: "c".repeat(64),
  },
  endpoint,
  catalog_digest: "d".repeat(64),
};
const capabilities = {
  protocol_version: 2,
  driver: true,
  persistent_process: true,
  authority_gateway_id: catalog.installation_id,
  room_link: { enabled: true, profile: "ada", catalog, endpoint },
  features: ["peer_renewal_horizon"],
  methods: ["groups.peer.invite", "groups.peer.revoke"],
  seatable_profiles: ["ada"],
  max_log_limit: 500,
};
const target = {
  kind: "peer",
  peer_id: "office",
  profile: "ada",
  installation_id: catalog.installation_id,
  capability_digest: catalog.catalog_digest,
} as const;

/** Only the gateway verifies the signature. These random bytes have no issuing key. */
function invitation(overrides: Record<string, unknown> = {}) {
  const now = Date.now() / 1000;
  const fields = {
    version: 2,
    grant_id: randomUUID(),
    room_id: scope.room_id,
    member_id: scope.member_id,
    home_install_id: authority,
    authority_gateway_id: authority,
    authority_epoch: scope.authority_epoch,
    target_install_id: catalog.installation_id,
    target_profile: "ada",
    execution_policy_digest: catalog.execution_policy.policy_digest,
    permissions: ["approve", "dispatch", "status", "stop"],
    issued_at: now,
    expires_at: now + 3600,
    status_expires_at: now + 86400,
    ...overrides,
  };
  const encoded = Buffer.from(JSON.stringify(fields)).toString("base64url");
  const grant = encoded + "." + randomBytes(32).toString("base64url");
  return { grant, target_profile: "ada", catalog, endpoint };
}

test("the owner seats only local profiles and registers the member's exact RoomLink catalog", async () => {
  const owner = home();
  const member = home();
  const offered = invitation();
  const calls: string[] = [];
  member.bot("default").call = async () =>
    assert.fail("Unexpected fallback to the default profile");
  member.bot("ada").call = async (method, params, schema) => {
    calls.push(method);
    assert.equal(params.profile, "ada");
    if (method === "groups.capabilities") return schema.parse(capabilities);
    if (method === "groups.peer.invite") {
      assert.deepEqual(params, { ...scope, profile: "ada" });
      return schema.parse(offered);
    }
    assert.equal(method, "groups.peer.revoke");
    assert.ok(params.grant === offered.grant);
    return schema.parse({ revoked: true });
  };
  const room = {
    room_id: scope.room_id,
    name: "Review",
    created_at: 5,
    authority_gateway_id: authority,
    authority_epoch: scope.authority_epoch,
    members: [
      { member_id: "host", profile: "default", handle: "host", display_name: "Host" },
      { member_id: scope.member_id, profile: "ada", handle: "review", display_name: "Ada", target },
    ],
  };
  const route = { room_id: scope.room_id, member_id: scope.member_id, status: "ready" };
  owner.api.request = async () =>
    assert.fail("A peer must never enter the owner's local seat list");
  owner.bot("default").call = async (method, params, schema) => {
    calls.push(method);
    if (method === "groups.capabilities")
      return schema.parse({ driver: true, seatable_profiles: ["default"] });
    assert.equal(params.room_id, scope.room_id);
    if (method === "groups.create") {
      assert.deepEqual(params.members, room.members);
      return schema.parse({ room });
    }
    if (method === "groups.state")
      return schema.parse({
        room,
        driver_status: {
          working: false,
          peer_routes: calls.includes("groups.peer.register") ? [route] : [],
        },
      });
    assert.equal(method, "groups.peer.register");
    assert.equal(params.member_id, scope.member_id);
    assert.ok(params.grant === offered.grant);
    assert.equal(params.target_url, catalog.endpoint.url);
    assert.equal(params.target_profile, "ada");
    assert.deepEqual(params.catalog, catalog);
    assert.equal("api_key" in params, false);
    return schema.parse({
      registered: true,
      mode: "direct",
      transport_security: "tls",
      target_install_id: catalog.installation_id,
      target_profile: "ada",
    });
  };
  const made = await createRoom(owner, {
    roomId: scope.room_id,
    name: room.name,
    members: [
      { memberId: "host", profile: "default", handle: "host", name: "Host" },
      { memberId: scope.member_id, profile: "ada", handle: "review", name: "Ada", target },
    ],
  });
  assert.equal(made.authority_gateway_id, authority);
  assert.equal(made.authority_epoch, scope.authority_epoch);
  const invite = await invitePeer(member, "ada", scope);
  await registerPeer(owner, made.room_id, scope.member_id, invite);
  const state = await roomState(owner, made.room_id);
  assert.deepEqual(state.driver_status?.peer_routes, [route]);
  await revokePeer(member, "ada", invite.grant);
  assert.deepEqual(
    calls.filter((method) => method.startsWith("groups.peer.")),
    ["groups.peer.invite", "groups.peer.register", "groups.peer.revoke"],
  );
});

test("expired dispatch cannot join but status authority can still revoke this seat", async () => {
  const hub = home();
  const now = Date.now() / 1000;
  const expired = invitation({ issued_at: now - 3601, expires_at: now - 1 });
  assert.equal(peerInviteSchema.safeParse(expired).success, false);
  let revokes = 0;
  hub.bot("ada").call = async (method, _params, schema) => {
    if (method === "groups.capabilities") return schema.parse(capabilities);
    assert.equal(method, "groups.peer.revoke");
    revokes++;
    return schema.parse({ revoked: true });
  };
  await revokePeer(hub, "ada", expired.grant);
  const ended = invitation({
    issued_at: now - 3601,
    expires_at: now - 1,
    status_expires_at: now - 1,
  });
  await assert.rejects(revokePeer(hub, "ada", ended.grant), RoomRefusal);
  await assert.rejects(revokePeer(hub, "bora", expired.grant), RoomRefusal);
  await assert.rejects(
    revokePeer(hub, "ada", expired.grant, { ...scope, member_id: "other" }),
    RoomRefusal,
  );
  await assert.rejects(invitePeer(hub, "ada", scope, "f".repeat(64)), RoomRefusal);
  assert.equal(revokes, 1);
});

test("a stale authority, substituted endpoint or foreign grant is refused before registration", async () => {
  const hub = home();
  let registrations = 0;
  hub.bot("default").call = async (method, _params, schema) => {
    if (method !== "groups.state") registrations++;
    return schema.parse({
      room: {
        room_id: scope.room_id,
        name: "Review",
        created_at: 1,
        authority_gateway_id: authority,
        authority_epoch: scope.authority_epoch + 1,
        members: [{ member_id: scope.member_id, profile: "ada", handle: "review", target }],
      },
    });
  };
  const current = invitation();
  assert.equal(peerScopeSchema.safeParse({ ...scope, status_ttl_seconds: 10 }).success, false);
  assert.equal(peerScopeSchema.safeParse({ ...scope, target_url: endpoint.url }).success, false);
  for (const invite of [
    current,
    invitation({ room_id: "other" }),
    invitation({ member_id: "other" }),
    invitation({ target_profile: "bora" }),
    invitation({ execution_policy_digest: "e".repeat(64) }),
    { ...current, endpoint: { ...endpoint, url: "https://outside.example.test" } },
  ])
    await assert.rejects(registerPeer(hub, scope.room_id, scope.member_id, invite), RoomRefusal);
  assert.equal(registrations, 0);
});

test("a refused invitation never exposes the gateway's error detail or a bearer grant", async () => {
  const hub = home();
  const marker = randomUUID();
  hub.bot("ada").call = async (method, _params, schema) => {
    if (method === "groups.capabilities") return schema.parse(capabilities);
    throw Object.assign(new Error(marker), {
      data: { reason: "permission_denied", detail: marker },
    });
  };
  await assert.rejects(
    invitePeer(hub, "ada", scope),
    (error: unknown) =>
      error instanceof RoomRefusal &&
      error.reason === "permission_denied" &&
      error.detail === null &&
      !error.message.includes(marker) &&
      !error.cause,
  );
  hub.bot("ada").call = async (_method, _params, schema) =>
    schema.parse({
      ...capabilities,
      room_link: { ...capabilities.room_link, profile: "bora" },
    });
  await assert.rejects(roomLinkCapabilities(hub, "ada"), RoomRefusal);
});
