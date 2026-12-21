import { isDeepStrictEqual } from "node:util";

import { groups, NoSuchBot, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import { roomMemberId, seatBotId } from "../live/group-live";
import { runRoomAction } from "./ability-dispatch";
import { BindingError } from "./bindings";
import { installationOf } from "./identity";
import { companyHomes, type CompanySource } from "./installations";
import { locateProfile } from "./profile-dispatch";

type NewRoom = Parameters<typeof groups.createRoom>[1];
type CompanyRoom = Omit<NewRoom, "members"> & {
  members: (Omit<groups.NewRoomMember, "target"> & { botId: string })[];
};
type Seat = Pick<CompanyRoom["members"][number], "botId" | "memberId" | "profile">;
type Peer = {
  botId: string;
  memberId: string;
  target: Extract<groups.NewRoomMember["target"], { kind: "peer" }>;
  catalog: groups.PeerCatalog;
  horizon: boolean;
  verify: () => Promise<unknown>;
};

function refuse(error: unknown): never {
  if (groups.isRoomGone(error)) throw new ORPCError("NOT_FOUND");
  if (error instanceof groups.RoomRefusal) {
    if (error.reason === "invalid_params") throw new ORPCError("BAD_REQUEST");
    if (error.reason === "unseatable" || error.reason === "room_link_unavailable")
      throw new ORPCError("PRECONDITION_FAILED");
    if (error.reason === "peer_target_mismatch" || error.reason === "invalid_room_grant")
      throw new ORPCError("CONFLICT");
  }
  if (error instanceof NoSuchBot) throw new ORPCError("PRECONDITION_FAILED");
  if (error instanceof BindingError && error.reason !== "unreachable")
    throw new ORPCError(error.reason === "changed" ? "CONFLICT" : "PRECONDITION_FAILED");
  throw new ORPCError("SERVICE_UNAVAILABLE");
}

async function ownership(source: CompanySource, hub: HermesHub) {
  const homes = await companyHomes(source.db);
  const primary = homes.find((home) => home.primary);
  if (!primary || primary.id !== installationOf(hub) || (await source.hermes()) !== hub)
    throw new BindingError("mismatch");
  return { homes, primary, authority: `install:${primary.identity}` };
}

/** Resolve the entire roster before creating a room or issuing the first invitation. */
async function preflight(source: CompanySource, hub: HermesHub, seats: Seat[]) {
  const { homes, primary, authority } = await ownership(source, hub);
  const peers = new Map<string, Peer>();
  const bindings = [];
  if (
    seats.length < groups.ROOM_MIN_MEMBERS ||
    seats.length > groups.ROOM_MAX_MEMBERS ||
    new Set(seats.map((seat) => seat.botId)).size !== seats.length
  )
    throw new BindingError("mismatch");
  for (const { botId, memberId, profile } of seats) {
    const binding = await locateProfile(source, botId);
    const home = homes.find((row) => row.id === binding.bot.installationId);
    if (!home || roomMemberId(botId) !== memberId || binding.bot.profile.name !== profile)
      throw new BindingError("mismatch");
    bindings.push(binding);
    if (home.id === primary.id) {
      if (binding.kind !== "local" || binding.hub !== hub) throw new BindingError("mismatch");
      continue;
    }
    const reply = await runRoomAction(source, botId, { op: "capabilities" });
    if (reply.op !== "capabilities") throw new BindingError("mismatch");
    const { room_link: link, methods, features, authority_gateway_id } = reply.capabilities;
    if (
      !link.enabled ||
      !methods.includes("groups.peer.invite") ||
      !methods.includes("groups.peer.revoke")
    )
      throw new BindingError("unsupported");
    if (link.profile !== profile || authority_gateway_id !== `install:${home.identity}`)
      throw new BindingError("mismatch");
    peers.set(memberId, {
      botId,
      memberId,
      target: {
        kind: "peer",
        profile,
        peer_id: home.id,
        installation_id: link.catalog.installation_id,
        capability_digest: link.catalog.catalog_digest,
      },
      catalog: link.catalog,
      horizon: features.includes("peer_renewal_horizon"),
      verify: binding.verify,
    });
  }
  if (peers.size) {
    const caps = await groups.roomLinkCapabilities(hub, groups.ROOM_OWNER);
    if (caps.authority_gateway_id !== authority) throw new BindingError("mismatch");
    if (!caps.driver || !caps.persistent_process || !caps.methods.includes("groups.peer.register"))
      throw new BindingError("unsupported");
  }
  await Promise.all(bindings.map((binding) => binding.verify()));
  return { peers, authority };
}

function ready(state: groups.HermesRoomState, memberId: string) {
  return state.driver_status?.peer_routes?.some(
    (route) =>
      route.room_id === state.room.room_id &&
      route.member_id === memberId &&
      route.status === "ready",
  );
}

async function register(
  source: CompanySource,
  hub: HermesHub,
  peer: Peer,
  scope: groups.PeerScope,
  wasReady: boolean,
) {
  const reply = await runRoomAction(source, peer.botId, {
    op: "invite",
    scope,
    digest: peer.target.capability_digest,
  });
  if (reply.op !== "invite" || !isDeepStrictEqual(reply.invite.catalog, peer.catalog))
    throw new BindingError("changed");
  await peer.verify();
  try {
    await groups.registerPeer(hub, scope.room_id, peer.memberId, reply.invite, peer.target);
  } catch (error) {
    // A lost reply can follow an accepted registration. Revoking a live seat also revokes all
    // its earlier grants, so only clean up a late invitation after a confirmed disband.
    const state = await groups.roomState(hub, scope.room_id, true);
    const { room } = state;
    const seat = room.members.find((member) => member.member_id === peer.memberId);
    if (
      room.room_id !== scope.room_id ||
      room.authority_gateway_id !== scope.authority_gateway_id ||
      room.authority_epoch !== scope.authority_epoch ||
      !isDeepStrictEqual(seat?.target, peer.target)
    )
      throw new BindingError("changed");
    if (room.disbanded_at != null) {
      await runRoomAction(source, peer.botId, { op: "revoke", scope, grant: reply.invite.grant });
      throw new groups.RoomRefusal("gone", null);
    }
    if (
      !(error instanceof groups.RoomRefusal) ||
      error.reason !== "peer_unreachable" ||
      wasReady ||
      !ready(state, peer.memberId)
    )
      throw error;
  }
}

// Hermes owns the route and the grant. After restart the first use renews even a ready route.
const RENEW_AFTER_MS = 20 * 60 * 60 * 1000;
const DISPATCH_SECONDS = 24 * 60 * 60;
const recent = new WeakMap<HermesHub, Map<string, number>>();
const joining = new WeakMap<HermesHub, Map<string, Promise<void>>>();

async function join(
  source: CompanySource,
  hub: HermesHub,
  state: groups.HermesRoomState,
  plan: Awaited<ReturnType<typeof preflight>>,
) {
  const { room } = state;
  if (room.disbanded_at != null) throw new groups.RoomRefusal("gone", null);
  if (room.authority_gateway_id !== plan.authority || !room.authority_epoch)
    throw new BindingError("changed");
  for (const seat of room.members) {
    const target = seat.target?.kind === "peer" ? seat.target : undefined;
    if (!isDeepStrictEqual(target, plan.peers.get(seat.member_id)?.target))
      throw new BindingError("changed");
  }
  if (!plan.peers.size) return;
  const times = recent.get(hub) ?? new Map<string, number>();
  const pending = joining.get(hub) ?? new Map<string, Promise<void>>();
  recent.set(hub, times);
  joining.set(hub, pending);
  for (const peer of plan.peers.values()) {
    const scope: groups.PeerScope = {
      room_id: room.room_id,
      member_id: peer.memberId,
      home_install_id: plan.authority,
      authority_gateway_id: plan.authority,
      authority_epoch: room.authority_epoch,
      ttl_seconds: DISPATCH_SECONDS,
      ...(peer.horizon ? { status_ttl_seconds: 30 * DISPATCH_SECONDS } : {}),
    };
    const key = room.room_id + "/" + JSON.stringify([scope, peer.target]);
    const underway = pending.get(key);
    if (underway) {
      await underway;
      continue;
    }
    const wasReady = !!ready(state, peer.memberId);
    const now = Date.now();
    if (wasReady && (times.get(key) ?? 0) > now) continue;
    times.delete(key);
    const work = register(source, hub, peer, scope, wasReady);
    pending.set(key, work);
    try {
      await work;
      const oldest = times.keys().next();
      if (times.size >= 1024 && !oldest.done) times.delete(oldest.value);
      times.set(key, now + RENEW_AFTER_MS);
    } finally {
      pending.delete(key);
    }
  }
}

export async function createCompanyRoom(
  source: CompanySource,
  hub: HermesHub,
  input: CompanyRoom,
): Promise<groups.HermesRoom> {
  try {
    const plan = await preflight(source, hub, input.members);
    const members = input.members.map(({ memberId, profile, handle, name }) => ({
      memberId,
      profile,
      handle,
      name,
      target: plan.peers.get(memberId)?.target,
    }));
    const room = await groups.createRoom(hub, { ...input, members });
    await join(source, hub, { room }, plan);
    return room;
  } catch (error) {
    refuse(error);
  }
}

export async function verifyRoomPeers(
  source: CompanySource,
  hub: HermesHub,
  state: groups.HermesRoomState,
): Promise<void> {
  try {
    const seats = state.room.members.map((seat) => {
      const botId = seatBotId(seat);
      if (!botId) throw new BindingError("mismatch");
      return { botId, memberId: seat.member_id, profile: seat.profile };
    });
    await join(source, hub, state, await preflight(source, hub, seats));
  } catch (error) {
    refuse(error);
  }
}

/** The owner stops all work and revokes even retained routes before tombstoning the room.
 * Resolving today's roster here could strand a retired member's original grant. */
export async function revokeRoomPeers(
  source: CompanySource,
  hub: HermesHub,
  room: groups.HermesRoom,
): Promise<void> {
  try {
    const { authority } = await ownership(source, hub);
    if (room.authority_gateway_id !== authority || !room.authority_epoch)
      throw new BindingError("changed");
    if (room.members.some((member) => member.target?.kind === "peer")) {
      const { room: current } = await groups.roomState(hub, room.room_id, true);
      if (
        current.room_id !== room.room_id ||
        current.authority_gateway_id !== authority ||
        current.authority_epoch !== room.authority_epoch ||
        !isDeepStrictEqual(current.members, room.members)
      )
        throw new BindingError("changed");
    }
    await groups.disbandRoom(hub, room.room_id);
    const times = recent.get(hub);
    if (times)
      for (const key of times.keys()) if (key.startsWith(room.room_id + "/")) times.delete(key);
  } catch (error) {
    refuse(error);
  }
}
