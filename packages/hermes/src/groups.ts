import { isUtf8 } from "node:buffer";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { isDeepStrictEqual, promisify } from "node:util";

import { z } from "zod";

import type { BotConnection } from "./connection";
import type { HermesHub } from "./hub";
import { hermesProcessEnv } from "./install";
import { assertProfileName, PROFILE_NAME } from "./profile-name";
import {
  correctionOf,
  installIdSchema,
  steerResultSchema,
  transcriptRowSchema,
  type Correction,
  type TranscriptRow,
} from "./schemas";
import { ROOM_SOURCE } from "./session-source";
import { quotedWords } from "./words";

// Group chats are Hermes's hosted rooms (`groups.*` on the shared gateway, served at 1.0.7). A room
// lives in the store of the profile whose connection created it; Novogent makes every room on the
// main Bot's connection, so one `groups.list` there lists them all. A connection bound to one
// profile seats only that profile and the ones its `hosted_rooms.profiles` config names, so a
// room's local members get an entry there before the room is made (`seatMembers`). A remote member
// lends its own profile through a gateway-issued RoomLink grant. Each member answers in
// its own hidden session titled `Group: <room id>` in its own profile (its own memory and tools);
// the room's log holds only what was said, and that copy holds each turn's steps.

/** The profile whose store keeps every room Novogent makes. */
export const ROOM_OWNER = "default";
/** Novogent shows a room as one conversation, held in this thread; see {@link threadFor}. */
export const ROOM_THREAD = "main";
/** How Hermes reads a mention in a room message (`_MENTION_RE` in its room discussion). */
const MENTION = /@([A-Za-z0-9][A-Za-z0-9._:-]*)/g;
export const ROOM_MIN_MEMBERS = 2;
export const ROOM_MAX_MEMBERS = 6;
/** Hermes refuses a message over 64 KiB. */
export const ROOM_MAX_TEXT_BYTES = 64 * 1024;
/** The longest `groups.log` page Hermes serves. */
export const ROOM_LOG_PAGE = 500;

const identifier = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/);
const profileName = z.string().regex(PROFILE_NAME);
const gatewayId = z
  .string()
  .refine(
    (value) =>
      value.startsWith("install:") &&
      installIdSchema.safeParse(value.slice("install:".length)).success,
  );
const digest = z.string().regex(/^[0-9a-f]{64}$/);
const epoch = z.int().positive();
const transport = z.enum(["tls", "loopback"]);
const endpoint = z
  .strictObject({
    available: z.literal(true),
    url: z.string(),
    transport_security: transport,
  })
  .refine(({ url, transport_security }) => {
    // Keep the advertised bytes. Never turn a URL with credentials, a query or a fragment into
    // another URL by stripping them. Only loopback allows cleartext in Hermes.
    if (
      !/^https?:\/\/[^/]/i.test(url) ||
      !URL.canParse(url) ||
      /[?#\\\s]/.test(url) ||
      url.endsWith("/")
    )
      return false;
    const parsed = new URL(url);
    if (parsed.username || parsed.password || !parsed.hostname) return false;
    if (transport_security === "tls") return parsed.protocol === "https:";
    const host = parsed.hostname.replace(/\.$/, "");
    return (
      parsed.protocol === "http:" &&
      (host === "localhost" ||
        host.endsWith(".localhost") ||
        host === "[::1]" ||
        /^127\.\d+\.\d+\.\d+$/.test(host))
    );
  });

export const peerTargetSchema = z.strictObject({
  kind: z.literal("peer"),
  peer_id: identifier,
  installation_id: gatewayId,
  profile: profileName,
  capability_digest: digest,
});
const memberTarget = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("local"), profile: profileName }),
  peerTargetSchema,
]);

/** The direct, text-only catalog the canonical gateway lends for this profile. */
export const peerCatalogSchema = z.strictObject({
  installation_id: gatewayId,
  protocol_versions: z.tuple([z.literal(2)]),
  link_modes: z.tuple([z.literal("direct")]),
  persistent_process: z.literal(true),
  text: z.literal(true),
  attachments: z.literal(false),
  execution_policy: z.strictObject({
    version: z.literal(1),
    target_profile: profileName,
    enabled_toolsets: z
      .array(identifier)
      .min(1)
      .max(128)
      .refine((tools) => tools.includes("bot_room") && new Set(tools).size === tools.length),
    approval_mode: z.enum(["manual", "smart"]),
    max_iterations: z.int().positive(),
    policy_digest: digest,
  }),
  endpoint,
  catalog_digest: digest,
});
export type PeerCatalog = z.infer<typeof peerCatalogSchema>;

const advertised = z.strictObject({ catalog: peerCatalogSchema, endpoint });
const roomLink = z.discriminatedUnion("enabled", [
  advertised.extend({ enabled: z.literal(true), profile: profileName }),
  z.strictObject({
    enabled: z.literal(false),
    reason: z.enum([
      "api_server_required",
      "durable_run_storage_required",
      "gateway_roomlink_secret_unavailable",
      "execution_policy_unsupported",
      "endpoint_required",
    ]),
  }),
]);
export const roomLinkCapabilitiesSchema = z
  .strictObject({
    protocol_version: z.literal(2),
    driver: z.boolean(),
    persistent_process: z.boolean(),
    authority_gateway_id: gatewayId,
    room_link: roomLink,
    methods: z.array(z.string()),
    features: z.array(z.string()),
    max_log_limit: z.int().positive(),
    seatable_profiles: z.array(z.string()),
  })
  .refine(
    ({ room_link: link, authority_gateway_id }) =>
      !link.enabled ||
      (link.catalog.installation_id === authority_gateway_id &&
        link.catalog.execution_policy.target_profile === link.profile &&
        isDeepStrictEqual(link.endpoint, link.catalog.endpoint)),
  );
export type RoomLinkCapabilities = z.infer<typeof roomLinkCapabilitiesSchema>;

const DAY = 86_400;
const MAX_HORIZON = 30 * DAY;
const coordinates = z.strictObject({
  room_id: identifier,
  member_id: identifier,
  home_install_id: gatewayId,
  authority_gateway_id: gatewayId,
  authority_epoch: epoch,
});
export const peerScopeSchema = coordinates
  .extend({
    ttl_seconds: z.number().min(60).max(DAY).optional(),
    status_ttl_seconds: z.number().max(MAX_HORIZON).optional(),
  })
  .refine(
    (scope) =>
      scope.home_install_id === scope.authority_gateway_id &&
      (scope.status_ttl_seconds === undefined ||
        scope.status_ttl_seconds >= (scope.ttl_seconds ?? 3600)),
  );
export type PeerScope = z.infer<typeof peerScopeSchema>;

const token = z
  .string()
  .max(16 * 1024)
  .regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/);
const claims = coordinates.extend({
  version: z.literal(2),
  grant_id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:@/-]{0,255}$/),
  target_install_id: gatewayId,
  target_profile: profileName,
  execution_policy_digest: digest,
  permissions: z.tuple([
    z.literal("approve"),
    z.literal("dispatch"),
    z.literal("status"),
    z.literal("stop"),
  ]),
  issued_at: z.number(),
  expires_at: z.number(),
  status_expires_at: z.number().optional(),
});

/** Inspect timing and coordinates only. The issuing gateway authenticates the grant at the probe. */
function inspectGrant(grant: string, operation: "dispatch" | "status") {
  if (!token.safeParse(grant).success) return;
  try {
    const bytes = Buffer.from(grant.slice(0, grant.indexOf(".")), "base64url");
    const value = claims.parse(JSON.parse(bytes.toString("utf8")));
    const now = Date.now() / 1000;
    const horizon = value.status_expires_at ?? value.expires_at;
    if (
      value.home_install_id !== value.authority_gateway_id ||
      value.issued_at >= value.expires_at ||
      value.expires_at > value.issued_at + DAY ||
      value.expires_at > horizon ||
      horizon > value.issued_at + MAX_HORIZON ||
      now < value.issued_at - 30 ||
      now >= (operation === "dispatch" ? value.expires_at : horizon)
    )
      return;
    return value;
  } catch {
    return;
  }
}

export const peerInviteSchema = advertised
  .extend({ grant: token, target_profile: profileName })
  .refine(({ grant, target_profile, catalog, endpoint }) => {
    const scope = inspectGrant(grant, "dispatch");
    return (
      scope &&
      scope.target_profile === target_profile &&
      scope.target_install_id === catalog.installation_id &&
      catalog.execution_policy.target_profile === target_profile &&
      catalog.execution_policy.policy_digest === scope.execution_policy_digest &&
      isDeepStrictEqual(endpoint, catalog.endpoint)
    );
  });
export type PeerInvite = z.infer<typeof peerInviteSchema>;

const roomMemberSchema = z
  .object({
    member_id: z.string(),
    profile: z.string(),
    handle: z.string(),
    display_name: z.string().nullish(),
    target: memberTarget.nullish(),
  })
  .refine((row) => !row.target || row.target.profile === row.profile);

const roomSchema = z.object({
  room_id: z.string(),
  authority_gateway_id: gatewayId.optional(),
  authority_epoch: epoch.optional(),
  name: z.string(),
  members: z.array(roomMemberSchema),
  created_at: z.number(),
  updated_at: z.number().nullish(),
  latest_seq: z.number().nullish(),
  disbanded_at: z.number().nullish(),
  /** Counts the room's own changes; a change of its members names the one it was read at. */
  revision: z.int().nullish(),
});
export type HermesRoom = z.infer<typeof roomSchema>;
const createdRoom = roomSchema.required({ authority_gateway_id: true, authority_epoch: true });

const actorSchema = z.object({
  kind: z.string(),
  id: z.string().nullish(),
  profile: z.string().nullish(),
  display_name: z.string().nullish(),
});

/** One entry of a room's log. Its payload's fields depend on `kind`; readers parse what they use. */
const roomEventSchema = z.object({
  seq: z.number(),
  event_id: z.string(),
  kind: z.string(),
  actor: actorSchema,
  payload: z.record(z.string(), z.unknown()),
  created_at: z.number(),
});
export type HermesRoomEvent = z.infer<typeof roomEventSchema>;

const logSchema = z.object({
  events: z.array(roomEventSchema),
  cursor: z.number().nullish(),
  latest_seq: z.number().nullish(),
  has_more: z.boolean().nullish(),
});

const capabilitiesSchema = z.object({
  driver: z.boolean(),
  methods: z.array(z.string()).nullish(),
  seatable_profiles: z.array(z.string()).nullish(),
});
export type RoomCapabilities = z.infer<typeof capabilitiesSchema>;

const pendingActionSchema = z.object({
  kind: z.string(),
  member_id: z.string().nullish(),
  task_id: z.string().nullish(),
  execution_generation: z.number().nullish(),
  request_id: z.string().nullish(),
  approval: z
    .object({
      command: z.string().nullish(),
      description: z.string().nullish(),
      choices: z.array(z.string()).nullish(),
    })
    .nullish(),
});
export type RoomAction = z.infer<typeof pendingActionSchema>;

const activitySchema = z.object({
  member_id: z.string(),
  status: z.string(),
  round_index: z.number().nullish(),
  started_at: z.number().nullish(),
  /** The tool the member runs now, when this process runs the turn. */
  tool: z.string().nullish(),
  progress_at: z.number().nullish(),
});

const stateSchema = z.object({
  room: roomSchema,
  context: z
    .object({
      purpose: z.string(),
      notes: z.string(),
      routing: z.string(),
      lead_member_id: z.string().nullish(),
    })
    .nullish(),
  driver_status: z
    .object({
      working: z.boolean(),
      blocked: z.boolean().nullish(),
      pending_actions: z.array(pendingActionSchema).nullish(),
      member_activity: z.array(activitySchema).nullish(),
      peer_routes: z
        .array(
          z.strictObject({
            room_id: identifier,
            member_id: identifier,
            status: z.enum(["ready", "unavailable", "needs_reauthorization"]),
          }),
        )
        .optional(),
      last_error: z.string().nullish(),
      max_continues: z.number().nullish(),
    })
    .nullish(),
});
export type HermesRoomState = z.infer<typeof stateSchema>;

/** Hermes refused a room call; `reason` is its code (`invalid_params`, `permission_denied`, …). */
export class RoomRefusal extends Error {
  constructor(
    readonly reason: string,
    readonly detail: string | null,
  ) {
    super(detail ? `${reason}: ${detail}` : reason);
    this.name = "RoomRefusal";
  }
}

const refusalSchema = z.object({
  data: z.object({ reason: z.string(), detail: z.string().nullish() }),
});

/** Runs a room call, turning Hermes's refusal into a `RoomRefusal`. */
async function refusing<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    const refusal = refusalSchema.safeParse(error);
    if (refusal.success)
      throw new RoomRefusal(refusal.data.data.reason, refusal.data.data.detail ?? null);
    throw error;
  }
}

/** True when Hermes no longer shows the room: it was disbanded, or it was never this owner's. */
export function isRoomGone(error: unknown): boolean {
  return error instanceof RoomRefusal && error.reason === "gone";
}

/**
 * Runs a read that names only the room. At 0.23.4 Hermes answers such a read of a disbanded room
 * with a bare `invalid_params`, and of a room this caller does not hold with `permission_denied`;
 * both mean the room is gone.
 */
async function reading<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await refusing(call);
  } catch (error) {
    if (
      error instanceof RoomRefusal &&
      (error.reason === "invalid_params" || error.reason === "permission_denied")
    )
      throw new RoomRefusal("gone", error.detail);
    throw error;
  }
}

const owner = (hub: HermesHub): BotConnection => hub.bot(ROOM_OWNER);

/** What this Hermes can do with rooms on the owner's connection; `driver` false: no turns run. */
export function roomCapabilities(hub: HermesHub): Promise<RoomCapabilities> {
  return refusing(() => owner(hub).call("groups.capabilities", {}, capabilitiesSchema));
}

const peerReason = z.enum([
  "gone",
  "invalid_params",
  "permission_denied",
  "profile_mismatch",
  "room_link_unavailable",
  "runtime_coordination_required",
  "invalid_room_grant",
  "room_reauthorization_required",
  "room_disbanding_retry",
  "peer_target_mismatch",
  "peer_target_unsupported",
  "peer_unreachable",
]);

/** A gateway exception can quote a bearer grant. Only its known refusal code can leave here. */
async function peerCall<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await refusing(call);
  } catch (error) {
    const reason = peerReason.safeParse(error instanceof RoomRefusal ? error.reason : null);
    throw new RoomRefusal(
      reason.success
        ? reason.data
        : error instanceof z.ZodError
          ? "peer_target_mismatch"
          : "peer_unreachable",
      null,
    );
  }
}

export async function roomLinkCapabilities(
  hub: HermesHub,
  profile: string,
): Promise<RoomLinkCapabilities> {
  if (!profileName.safeParse(profile).success) throw new RoomRefusal("profile_mismatch", null);
  const result = await peerCall(() =>
    hub.bot(profile).call("groups.capabilities", { profile }, roomLinkCapabilitiesSchema),
  );
  if (result.room_link.enabled && result.room_link.profile !== profile)
    throw new RoomRefusal("profile_mismatch", null);
  return result;
}

/** Mint at the member, scoped to the room owner's current epoch. The grant stays between servers. */
export async function invitePeer(
  hub: HermesHub,
  profile: string,
  scope: PeerScope,
  expectedDigest?: string,
): Promise<PeerInvite> {
  const request = peerScopeSchema.safeParse(scope);
  if (!request.success) throw new RoomRefusal("invalid_params", null);
  const caps = await roomLinkCapabilities(hub, profile);
  const link = caps.room_link;
  if (!link.enabled || !caps.methods.includes("groups.peer.invite"))
    throw new RoomRefusal("room_link_unavailable", null);
  if (expectedDigest !== undefined && link.catalog.catalog_digest !== expectedDigest)
    throw new RoomRefusal("peer_target_mismatch", null);
  if (
    request.data.status_ttl_seconds !== undefined &&
    !caps.features.includes("peer_renewal_horizon")
  )
    throw new RoomRefusal("peer_target_unsupported", null);
  const invitation = await peerCall(() =>
    hub.bot(profile).call("groups.peer.invite", { ...request.data, profile }, peerInviteSchema),
  );
  const issued = inspectGrant(invitation.grant, "dispatch");
  if (!issued || !isDeepStrictEqual(issuedCoordinates(issued), issuedCoordinates(request.data)))
    throw new RoomRefusal("invalid_room_grant", null);
  const ttl = request.data.ttl_seconds ?? 3600;
  if (
    issued.expires_at !== issued.issued_at + ttl ||
    (issued.status_expires_at ?? issued.expires_at) !==
      issued.issued_at + (request.data.status_ttl_seconds ?? ttl)
  )
    throw new RoomRefusal("invalid_room_grant", null);
  if (!isDeepStrictEqual(invitation.catalog, link.catalog))
    throw new RoomRefusal("peer_target_mismatch", null);
  return invitation;
}

function issuedCoordinates({
  room_id,
  member_id,
  home_install_id,
  authority_gateway_id,
  authority_epoch,
}: PeerScope) {
  return { room_id, member_id, home_install_id, authority_gateway_id, authority_epoch };
}

/** A status grant can still revoke this member's entire scope after dispatch access expires. */
export async function revokePeer(
  hub: HermesHub,
  profile: string,
  grant: string,
  scope?: PeerScope,
): Promise<void> {
  const issued = inspectGrant(grant, "status");
  if (
    !issued ||
    issued.target_profile !== profile ||
    (scope && !isDeepStrictEqual(issuedCoordinates(scope), issuedCoordinates(issued)))
  )
    throw new RoomRefusal("invalid_room_grant", null);
  const caps = await roomLinkCapabilities(hub, profile);
  if (caps.authority_gateway_id !== issued.target_install_id)
    throw new RoomRefusal("peer_target_mismatch", null);
  await peerCall(() =>
    hub
      .bot(profile)
      .call("groups.peer.revoke", { profile, grant }, z.strictObject({ revoked: z.literal(true) })),
  );
}

const registered = z.strictObject({
  registered: z.literal(true),
  mode: z.literal("direct"),
  transport_security: transport,
  target_install_id: gatewayId,
  target_profile: profileName,
});

/** Only the owner may register a grant. Hermes verifies the pinned catalog digest and probes the
 * signed grant at that catalog's endpoint before installing the route. */
export async function registerPeer(
  hub: HermesHub,
  roomId: string,
  memberId: string,
  invite: PeerInvite,
  expectedTarget?: z.infer<typeof peerTargetSchema>,
): Promise<void> {
  const checked = peerInviteSchema.safeParse(invite);
  if (!checked.success) throw new RoomRefusal("invalid_room_grant", null);
  const { grant, catalog, target_profile } = checked.data;
  const issued = inspectGrant(grant, "dispatch");
  if (!issued || issued.room_id !== roomId || issued.member_id !== memberId)
    throw new RoomRefusal("invalid_room_grant", null);
  const { room } = await peerCall(() => roomState(hub, roomId));
  const member = room.members.find((row) => row.member_id === memberId);
  const target = member?.target;
  if (room.disbanded_at != null) throw new RoomRefusal("gone", null);
  if (
    room.room_id !== roomId ||
    room.authority_gateway_id !== issued.authority_gateway_id ||
    room.authority_epoch !== issued.authority_epoch ||
    target?.kind !== "peer" ||
    (expectedTarget && !isDeepStrictEqual(target, expectedTarget)) ||
    target.profile !== target_profile ||
    target.installation_id !== catalog.installation_id ||
    target.capability_digest !== catalog.catalog_digest
  )
    throw new RoomRefusal("peer_target_mismatch", null);
  const result = await peerCall(() =>
    owner(hub).call(
      "groups.peer.register",
      {
        room_id: roomId,
        member_id: memberId,
        grant,
        target_profile,
        target_url: catalog.endpoint.url,
        catalog,
      },
      registered,
    ),
  );
  if (
    result.target_install_id !== target.installation_id ||
    result.target_profile !== target_profile ||
    result.transport_security !== catalog.endpoint.transport_security
  )
    throw new RoomRefusal("peer_target_mismatch", null);
}

const profileHomesSchema = z.object({
  profiles: z.array(z.object({ name: z.string(), path: z.string().nullish() })),
});

/**
 * Makes sure the owner's connection may seat these profiles: each one it cannot seat yet gets its
 * `hosted_rooms.profiles` entry (the profile's home, as Hermes lists it) in the owner's config.
 * Throws a `RoomRefusal` naming the profiles that still cannot sit in a room.
 */
export async function seatMembers(hub: HermesHub, profiles: string[]): Promise<void> {
  const seatable = new Set((await roomCapabilities(hub)).seatable_profiles ?? []);
  const missing = profiles.filter((profile) => profile !== ROOM_OWNER && !seatable.has(profile));
  if (missing.length === 0) return;
  const { profiles: homes } = await hub.api.request("GET", "/api/profiles", {
    schema: profileHomesSchema,
  });
  const entries: Record<string, string> = {};
  for (const profile of missing) {
    assertProfileName(profile);
    const home = homes.find((row) => row.name === profile)?.path;
    if (home) entries[profile] = home;
  }
  if (Object.keys(entries).length > 0) {
    // Hermes merges a partial config into the file it holds, under its own write lock.
    await hub.api.request("PUT", "/api/config", {
      profile: ROOM_OWNER,
      body: { config: { hosted_rooms: { profiles: entries } }, profile: ROOM_OWNER },
      schema: z.object({ ok: z.boolean() }),
    });
  }
  const now = new Set((await roomCapabilities(hub)).seatable_profiles ?? []);
  const still = missing.filter((profile) => !now.has(profile));
  if (still.length > 0) throw new RoomRefusal("unseatable", still.join(", "));
}

const run = promisify(execFile);
const seatsSchema = z.object({
  hosted_rooms: z.object({ profiles: z.record(z.string(), z.unknown()).nullish() }).nullish(),
});

/**
 * Takes a Bot's seat off the owner's `hosted_rooms.profiles`, for a Bot being deleted. Hermes lists
 * every seated profile among the Bots, so a seat left behind keeps a deleted Bot on every roster.
 * Hermes's config route only merges, so its own `config unset` removes the entry.
 */
export async function unseatMember(hub: HermesHub, profile: string): Promise<void> {
  assertProfileName(profile);
  if (profile === ROOM_OWNER) return;
  const config = await hub.api.request("GET", "/api/config", {
    profile: ROOM_OWNER,
    query: { include_defaults: false },
    schema: seatsSchema,
  });
  if (!config.hosted_rooms?.profiles || !(profile in config.hosted_rooms.profiles)) return;
  await run(hub.install.bin, ["config", "unset", `hosted_rooms.profiles.${profile}`], {
    env: hermesProcessEnv(hub.install),
    timeout: 60_000,
    maxBuffer: 1 << 20,
  });
}

/** Every room the owner keeps, newest activity first as Hermes orders them. */
export async function listRooms(hub: HermesHub): Promise<HermesRoom[]> {
  const rooms: HermesRoom[] = [];
  let offset: number | null = 0;
  // Hermes keeps at most 256 active rooms per host; the cap guards a paging loop that never ends.
  for (let page = 0; offset !== null && page < 4; page += 1) {
    const result = await refusing(() =>
      owner(hub).call(
        "groups.list",
        { limit: ROOM_LOG_PAGE, offset },
        z.object({ rooms: z.array(roomSchema), next_offset: z.number().nullish() }),
      ),
    );
    rooms.push(...result.rooms.filter((room) => room.disbanded_at == null));
    offset = result.next_offset ?? null;
  }
  return rooms;
}

const postedSchema = z.object({ error: z.string().nullable() });

/**
 * Posts a routine's result to a group under the routine's name, by Hermes's own delivery there, so
 * only the Bots it mentions answer. The same run is posted once however often this is called. False
 * when this Hermes keeps no such group.
 */
export async function postRoutineResult(
  hub: HermesHub,
  said: { room: string; routine: string; run: string; name: string; text: string },
): Promise<boolean> {
  const { error } = await hub.api.request("POST", "/api/plugins/novogent/routines/post", {
    body: said,
    schema: postedSchema,
  });
  if (error === null) return true;
  if (error.includes("no live Group Chat")) return false;
  throw new Error(error);
}

export interface NewRoomMember {
  /** The permanent seat in the room log, independent of the profile name used for execution. */
  memberId: string;
  profile: string;
  target?: z.infer<typeof memberTarget>;
  handle: string;
  name: string;
}

/**
 * Makes a room of 2 to 6 Bots, which `setRoomMembers` can change. `roomId` is the caller's and never reused.
 * Hermes writes a room's names, purpose and notes into its members' turns without a connection of
 * ours, so they are cleaned here.
 */
export async function createRoom(
  hub: HermesHub,
  input: { roomId: string; name: string; members: NewRoomMember[] },
): Promise<z.infer<typeof createdRoom>> {
  if (!identifier.safeParse(input.roomId).success) throw new RoomRefusal("invalid_params", null);
  const members = input.members.map((member) => {
    assertProfileName(member.profile);
    const target = memberTarget.optional().safeParse(member.target);
    if (!target.success || (target.data && target.data.profile !== member.profile))
      throw new RoomRefusal("peer_target_mismatch", null);
    return {
      member_id: member.memberId,
      profile: member.profile,
      handle: member.handle,
      display_name: quotedWords(member.name),
      ...(target.data ? { target: target.data } : {}),
    };
  });
  const local = members.filter((member) => member.target?.kind !== "peer");
  if (local.length)
    await seatMembers(
      hub,
      local.map((member) => member.profile),
    );
  const { room } = await refusing(() =>
    owner(hub).call(
      "groups.create",
      {
        room_id: input.roomId,
        name: quotedWords(input.name),
        members,
      },
      z.object({ room: createdRoom }),
    ),
  );
  if (
    room.room_id !== input.roomId ||
    room.members.length !== members.length ||
    members.some((member) => {
      const saved = room.members.find((row) => row.member_id === member.member_id);
      return (
        !saved ||
        saved.profile !== member.profile ||
        (member.target?.kind === "peer"
          ? !isDeepStrictEqual(saved.target, member.target)
          : saved.target?.kind === "peer")
      );
    })
  )
    throw new RoomRefusal("peer_target_mismatch", null);
  return room;
}

/** The room with its settings and, while Hermes runs it, who works, what waits and what failed. */
export function roomState(
  hub: HermesHub,
  roomId: string,
  includeDisbanded = false,
): Promise<HermesRoomState> {
  const params = { room_id: roomId, ...(includeDisbanded ? { include_disbanded: true } : {}) };
  return reading(() => owner(hub).call("groups.state", params, stateSchema));
}

/** Log entries after `sinceSeq`, oldest first; `cursor` is where the next read starts. */
export async function roomLog(
  hub: HermesHub,
  roomId: string,
  sinceSeq: number,
  limit = ROOM_LOG_PAGE,
): Promise<{ events: HermesRoomEvent[]; cursor: number; latestSeq: number; more: boolean }> {
  const page = await reading(() =>
    owner(hub).call(
      "groups.log",
      { room_id: roomId, since_seq: Math.max(0, sinceSeq), limit: Math.min(limit, ROOM_LOG_PAGE) },
      logSchema,
    ),
  );
  const last = page.events.at(-1)?.seq ?? sinceSeq;
  return {
    events: page.events,
    cursor: page.cursor ?? last,
    latestSeq: page.latest_seq ?? last,
    more: page.has_more ?? false,
  };
}

const routingWrites = new WeakMap<HermesHub, Map<string, Promise<boolean>>>();

/**
 * Keep the settings read and the write in order, even when checking the roster takes longer for
 * Setup than for Send. A failed setup must not broadcast a waiting message under the old settings.
 * Stop, approvals and other rooms never wait here.
 */
export async function withRoomRouting<T>(
  hub: HermesHub,
  roomId: string,
  operation: "setup" | "send",
  run: () => Promise<T>,
): Promise<T> {
  const rooms = routingWrites.get(hub) ?? new Map<string, Promise<boolean>>();
  routingWrites.set(hub, rooms);
  const previous = rooms.get(roomId) ?? Promise.resolve(true);
  const write = previous.then((confirmed) => {
    if (!confirmed && operation === "send") throw new RoomRefusal("routing_unconfirmed", null);
    return run();
  });
  const confirmed = write.then(
    () => true,
    () => (operation === "setup" ? false : previous),
  );
  rooms.set(roomId, confirmed);
  try {
    return await write;
  } finally {
    if (rooms.get(roomId) === confirmed) rooms.delete(roomId);
  }
}

/**
 * The thread a person's message goes to. Hermes hands only the first message of a thread to a
 * room's lead or to its automatic pick, so in a room that routes, a message naming nobody opens a
 * topic of its own, as Hermes's own app does. Everything else stays in the one thread, where every
 * member reads what was said since its last turn. A member keeps one session per room either way.
 */
export function threadFor(
  state: Pick<HermesRoomState, "room" | "context">,
  text: string,
  eventId: string,
): string {
  const routing = state.context?.routing;
  if (routing !== "lead" && routing !== "auto") return ROOM_THREAD;
  const { everyone, handles } = askedIn(state.room, text);
  return everyone || handles.length > 0 ? ROOM_THREAD : `topic-${eventId}`;
}

/** Whom a message to the room asks by name: everyone, and the members' handles in lower case. */
export function askedIn(
  room: Pick<HermesRoom, "members">,
  text: string,
): { everyone: boolean; handles: string[] } {
  const named = new Set([...text.matchAll(MENTION)].map(([, name = ""]) => name.toLowerCase()));
  return {
    everyone: named.has("all") || named.has("everyone"),
    handles: room.members
      .map(({ handle }) => handle.toLowerCase())
      .filter((each) => named.has(each)),
  };
}

/** The id Hermes's log gives a person's message sent under `eventId`. */
export const roomEventId = (eventId: string): string =>
  `user:${createHash("sha256").update(eventId).digest("hex")}`;

/**
 * Posts the person's message. `eventId` is the idempotency key: the same id sent again (a retry
 * after a dropped answer) is the same message, never a second one.
 */
export async function sendToRoom(
  hub: HermesHub,
  state: HermesRoomState,
  input: { eventId: string; text: string; files?: readonly RoomFile[] },
): Promise<{ seq: number }> {
  const result = await refusing(() =>
    owner(hub).call(
      "groups.send",
      {
        room_id: state.room.room_id,
        event_id: input.eventId,
        payload: {
          text: input.text,
          thread_id: threadFor(state, input.text, input.eventId),
          ...(input.files?.length ? { attachments: input.files } : {}),
        },
      },
      z.object({ event: z.object({ seq: z.number() }) }),
    ),
  );
  return { seq: result.event.seq };
}

/** Hermes's limits of a room message (`session_rules/hosted_attachments.py`). */
export const ROOM_MAX_FILES = 8;
export const ROOM_MAX_FILE_BYTES = 15_000_000;
export const ROOM_MAX_FILES_BYTES = 25_000_000;
/** A 15 MB file is 20 MB of base64 on one call. */
const FILE_CALL_MS = 120_000;

/** One file of a room message, in exactly the fields Hermes takes back in the message. */
export const roomFileSchema = z.object({
  attachment_id: z.string().regex(/^att_[0-9a-f]{32}$/),
  kind: z.enum(["image", "pdf", "file"]),
  name: z.string(),
  size: z.int().nonnegative(),
  mime: z.string(),
});
export type RoomFile = z.infer<typeof roomFileSchema>;

const PICTURES: readonly (readonly [mime: string, starts: RegExp])[] = [
  // eslint-disable-next-line no-control-regex
  ["image/png", /^\x89PNG\r\n\x1a\n/],
  ["image/jpeg", /^\xff\xd8\xff/],
  ["image/gif", /^GIF8[79]a/],
  ["image/bmp", /^BM/],
  ["image/webp", /^RIFF[\s\S]{4}WEBP/],
];
const MIME = /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/;

/**
 * The kind and type Hermes will take a file under. It refuses a picture or a PDF whose bytes say
 * otherwise, and either type on any other file, so both are read from the bytes, not the name.
 */
export function roomFileType(bytes: Uint8Array, given: string): Pick<RoomFile, "kind" | "mime"> {
  const head = Buffer.from(bytes.subarray(0, 16)).toString("latin1");
  const picture = PICTURES.find(([, starts]) => starts.test(head));
  if (picture) return { kind: "image", mime: picture[0] };
  if (head.startsWith("%PDF-")) return { kind: "pdf", mime: "application/pdf" };
  const mime = given.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  const claims = mime.startsWith("image/") || mime === "application/pdf" || mime.length > 127;
  const lies = mime.startsWith("text/") && (bytes.includes(0) || !isUtf8(bytes));
  return {
    kind: "file",
    mime: claims || lies || !MIME.test(mime) ? "application/octet-stream" : mime,
  };
}

/** Keeps a file for a message to name; Hermes drops it after an hour when none does. */
export async function uploadRoomFile(
  hub: HermesHub,
  roomId: string,
  input: { uploadId: string; name: string; type: string; bytes: Uint8Array },
): Promise<RoomFile> {
  return refusing(() =>
    owner(hub).call(
      "groups.attachment.upload",
      {
        room_id: roomId,
        upload_id: input.uploadId,
        ...roomFileType(input.bytes, input.type),
        name: input.name,
        data_base64: Buffer.from(input.bytes).toString("base64"),
      },
      roomFileSchema,
      FILE_CALL_MS,
    ),
  );
}

/** A file of the message `eventId` of the room's log, with its bytes. */
export async function downloadRoomFile(
  hub: HermesHub,
  roomId: string,
  eventId: string,
  attachmentId: string,
): Promise<{ file: RoomFile; bytes: Uint8Array<ArrayBuffer> }> {
  const { data_base64, ...file } = await reading(() =>
    owner(hub).call(
      "groups.attachment.download",
      { room_id: roomId, event_id: eventId, attachment_id: attachmentId },
      roomFileSchema.extend({ data_base64: z.string() }),
      FILE_CALL_MS,
    ),
  );
  return { file, bytes: new Uint8Array(Buffer.from(data_base64, "base64")) };
}

export type RoomSeat = HermesRoom["members"][number];
/** The messages of a thread Hermes hands a Bot on its first turn (`MAX_DISCUSSION_DELTA_LINES`). */
export const ROOM_NEWCOMER_MESSAGES = 24;
const changedMembers = z.object({ previous_members: z.array(roomMemberSchema) });
const threadMessage = z.object({
  thread_id: z.string().nullish(),
  attachments: z.array(z.unknown()).nullish(),
});

/**
 * What the room's log says to somebody joining: the seats Bots once held, which a returning Bot
 * takes back exactly as it was, and whether a person's message a new Bot reads first carries a file.
 * Hermes gives a message's files only to the Bots in the room when it was sent, and fails the turn
 * of a Bot handed one it may not read.
 */
export async function roomPast(
  hub: HermesHub,
  roomId: string,
): Promise<{ formerSeats: RoomSeat[]; recentFiles: boolean }> {
  const formerSeats = new Map<string, RoomSeat>();
  let thread: boolean[] = [];
  let since = 0;
  for (;;) {
    const page = await roomLog(hub, roomId, since);
    for (const event of page.events) {
      if (event.kind === "room.members_changed") {
        const past = changedMembers.safeParse(event.payload);
        for (const seat of past.data?.previous_members ?? []) formerSeats.set(seat.member_id, seat);
      }
      if (event.kind !== "message.user" && event.kind !== "message.member") continue;
      const said = threadMessage.safeParse(event.payload);
      if (said.data?.thread_id !== ROOM_THREAD) continue;
      const file = event.kind === "message.user" && !!said.data.attachments?.length;
      thread = [...thread, file].slice(-ROOM_NEWCOMER_MESSAGES);
    }
    if (!page.more || page.cursor <= since) break;
    since = page.cursor;
  }
  return { formerSeats: [...formerSeats.values()], recentFiles: thread.includes(true) };
}

/**
 * Changes who sits in the room, only while nothing in it runs. Hermes wants every staying seat back
 * unchanged and refuses with `room_membership_busy`, `_conflict` (the room changed since `state`),
 * `_lead` (the lead stays while it leads) or `_peer` (a Bot on another computer neither joins later
 * nor leaves).
 */
export async function setRoomMembers(
  hub: HermesHub,
  room: HermesRoom,
  eventId: string,
  members: readonly RoomSeat[],
): Promise<HermesRoom> {
  if (room.revision == null) throw new RoomRefusal("room_membership_conflict", null);
  const held = new Set(room.members.map((seat) => seat.member_id));
  const joining = members.filter((seat) => !held.has(seat.member_id));
  if (joining.length)
    await seatMembers(
      hub,
      joining.map((seat) => seat.profile),
    );
  const changed = await refusing(() =>
    owner(hub).call(
      "groups.members.update",
      {
        room_id: room.room_id,
        event_id: eventId,
        expected_revision: room.revision,
        members: members.map((seat) =>
          held.has(seat.member_id) || seat.display_name == null
            ? seat
            : { ...seat, display_name: quotedWords(seat.display_name) },
        ),
      },
      z.object({ room: roomSchema }),
    ),
  );
  return changed.room;
}

/** Stops the round: queued turns are cancelled and the running one is interrupted. */
export async function stopRoom(hub: HermesHub, roomId: string): Promise<void> {
  await refusing(() => owner(hub).call("groups.stop", { room_id: roomId }, z.unknown()));
}

/** One more budget of rounds for a discussion Hermes paused at its cap. */
export async function continueRoom(
  hub: HermesHub,
  roomId: string,
  discussionEventId: string,
): Promise<void> {
  await refusing(() =>
    owner(hub).call(
      "groups.continue",
      { room_id: roomId, discussion_event_id: discussionEventId },
      z.unknown(),
    ),
  );
}

/** Tries a member's failed or unsettled turn again, fenced on the exact attempt Hermes listed. */
export async function retryTask(
  hub: HermesHub,
  roomId: string,
  action: { member_id: string; task_id: string; execution_generation: number },
): Promise<void> {
  await refusing(() =>
    owner(hub).call(
      "groups.retry",
      {
        room_id: roomId,
        member_id: action.member_id,
        task_id: action.task_id,
        execution_generation: action.execution_generation,
      },
      z.unknown(),
    ),
  );
}

/**
 * Drops a peer member's turn that never ran, so that a stop does not wait for it. The peer's gateway
 * is asked first and must answer, which one that is gone never does (`peer_unreachable`).
 */
export async function discardTask(
  hub: HermesHub,
  roomId: string,
  action: { member_id: string; task_id: string; execution_generation: number },
): Promise<void> {
  await refusing(() =>
    owner(hub).call(
      "groups.discard",
      {
        room_id: roomId,
        member_id: action.member_id,
        task_id: action.task_id,
        execution_generation: action.execution_generation,
      },
      z.unknown(),
    ),
  );
}

/** Answers a member's approval. A room offers only `once` and `deny`. */
export async function approveTask(
  hub: HermesHub,
  roomId: string,
  action: { member_id: string; task_id: string; execution_generation: number; request_id: string },
  choice: "once" | "deny",
): Promise<void> {
  await refusing(() =>
    owner(hub).call(
      "groups.approve",
      {
        room_id: roomId,
        member_id: action.member_id,
        task_id: action.task_id,
        execution_generation: action.execution_generation,
        request_id: action.request_id,
        choice,
      },
      z.unknown(),
    ),
  );
}

export async function renameRoom(
  hub: HermesHub,
  roomId: string,
  eventId: string,
  name: string,
): Promise<void> {
  await refusing(() =>
    owner(hub).call(
      "groups.rename",
      { room_id: roomId, event_id: eventId, name: quotedWords(name) },
      z.object({ room: roomSchema }),
    ),
  );
}

/**
 * Writes the room's settings as one record: what it is for, its notes, and who answers a message
 * that names nobody (`everyone`, a `lead` who hands it on, or `auto`, picked per message).
 */
export async function setRoomContext(
  hub: HermesHub,
  roomId: string,
  input: {
    eventId: string;
    purpose: string;
    notes: string;
    routing: "everyone" | "lead" | "auto";
    lead: string | null;
  },
): Promise<{ seq: number }> {
  const lead = input.routing === "lead" ? (input.lead ?? "") : "";
  const { event } = await refusing(() =>
    owner(hub).call(
      "groups.context",
      {
        room_id: roomId,
        event_id: input.eventId,
        purpose: quotedWords(input.purpose),
        notes: quotedWords(input.notes),
        routing: input.routing,
        lead_member_id: lead,
      },
      z.object({
        context: z.object({ routing: z.literal(input.routing), lead_member_id: z.literal(lead) }),
        event: z.object({ seq: z.number() }),
      }),
    ),
  );
  return { seq: event.seq };
}

/** The most Hermes keeps of a room's notes (`MAX_NOTES_BYTES` in `session_rules/hosted_rooms.py`). */
export const ROOM_NOTES_MAX_BYTES = 4096;

/** What `notes` take of `ROOM_NOTES_MAX_BYTES`, as Hermes counts them once they are sent. */
export const roomNotesBytes = (notes: string): number =>
  Buffer.byteLength(quotedWords(notes).trim(), "utf8");

const contextNotes = z.object({ notes: z.string().nullish() });

/** The room's notes as they stood before the entry `seq` of its log; empty before their first. */
export async function roomNotesBefore(
  hub: HermesHub,
  roomId: string,
  seq: number,
): Promise<string> {
  for (let end = seq - 1; end > 0; end -= ROOM_LOG_PAGE) {
    const { events } = await roomLog(hub, roomId, Math.max(0, end - ROOM_LOG_PAGE));
    const last = events.findLast((event) => event.kind === "room.context_set" && event.seq <= end);
    if (last) return contextNotes.safeParse(last.payload).data?.notes ?? "";
  }
  return "";
}

/** Ends the room for good; its members' Bots and their own chats stay. */
export async function disbandRoom(hub: HermesHub, roomId: string): Promise<void> {
  await refusing(() =>
    owner(hub).call(
      "groups.disband",
      { room_id: roomId },
      z.object({
        tombstone: z.object({
          room_id: z.literal(roomId),
          disbanded_at: z.number(),
          idempotent: z.boolean(),
        }),
      }),
    ),
  );
}

/** The title of a member's own copy of a room, where its turns run. */
export const memberCopyTitle = (roomId: string) => `Group: ${roomId}`;

/** The room a member's copy belongs to, read from its title; null for any other session. */
export function roomOfMemberCopy(title: string | null): string | null {
  const room = title?.startsWith("Group: ") ? title.slice("Group: ".length).trim() : "";
  return room || null;
}

/** The stored id of a member's copy of the room; null before its first turn there. */
export async function findMemberCopy(bot: BotConnection, roomId: string): Promise<string | null> {
  const title = memberCopyTitle(roomId);
  const { sessions } = await bot.call(
    "session.list",
    { title, include_hidden: true, limit: 5 },
    z.object({
      sessions: z.array(
        z.object({
          id: z.string(),
          title: z.string().nullish(),
          source: z.string().nullish(),
          resolved_id: z.string().nullish(),
        }),
      ),
    }),
  );
  // A person may give a topic of their own the same title.
  const row = sessions.find((each) => each.title === title && each.source === ROOM_SOURCE);
  return row ? (row.resolved_id ?? row.id) : null;
}

/**
 * Attaches the connection to a member's copy, so its live events (text, steps) reach this
 * connection's subscribers. Returns the runtime session id those events carry. Nothing is ever
 * submitted to a copy: what a member says there is published to the room as it is.
 */
export async function followMemberCopy(
  bot: BotConnection,
  copyId: string,
): Promise<{ sessionId: string; running: boolean }> {
  const opened = await bot.call(
    "session.resume",
    { session_id: copyId, omit_messages: true },
    z.object({ session_id: z.string(), running: z.boolean().nullish() }),
  );
  return { sessionId: opened.session_id, running: opened.running ?? false };
}

/**
 * Says words into the turn a member runs in its copy: `steer` adds them at its next step,
 * `redirect` cuts the model request in flight and asks again with them. A copy that runs nothing
 * refuses. Hermes stops a whole room only, and an interrupt on a copy leaves the room waiting for it.
 */
export async function correctMember(
  bot: BotConnection,
  copyId: string,
  text: string,
  how: "steer" | "redirect",
): Promise<Correction> {
  const opened = await bot.call(
    "session.resume",
    { session_id: copyId, omit_messages: true },
    z.object({
      session_id: z.string(),
      running: z.boolean().nullish(),
      execution_generation: z.number().nullish(),
    }),
  );
  if (!opened.running) return "refused";
  try {
    return correctionOf(
      await bot.call(
        `session.${how}`,
        {
          session_id: opened.session_id,
          text,
          execution_generation: opened.execution_generation ?? 0,
        },
        steerResultSchema,
      ),
    );
  } catch (error) {
    // The turn it was meant for ended between the two calls.
    if (/stale_generation/.test(error instanceof Error ? error.message : String(error)))
      return "refused";
    throw error;
  }
}

const hostedSubmission = z.tuple([z.object({ task_id: z.string() }), z.unknown()]);
const displayMetadata = z.object({ submission_id: z.string() });

/** The room task a copy's request row runs: Hermes names it `hosted:[{room_id, task_id, …}, attempt]`. */
export function taskOfRow(row: TranscriptRow): string | null {
  if (row.role !== "user") return null;
  const meta = displayMetadata.safeParse(row.display_metadata);
  const name = meta.success ? meta.data.submission_id : "";
  if (!name.startsWith("hosted:")) return null;
  try {
    const parsed = hostedSubmission.safeParse(JSON.parse(name.slice("hosted:".length)));
    return parsed.success && parsed.data[0].task_id ? parsed.data[0].task_id : null;
  } catch {
    return null;
  }
}

/**
 * A member's newest turns in its copy, each with the rows that followed the request Hermes handed
 * it (its steps and its reply), oldest first. A turn whose request lies before the rows read is
 * left out rather than guessed.
 */
export async function memberTurns(
  bot: BotConnection,
  copyId: string,
  limit = 300,
): Promise<{ task: string; rows: TranscriptRow[] }[]> {
  const page = await bot.call(
    "session.transcript",
    { session_id: copyId, limit, order: "latest" },
    z.object({ rows: z.array(transcriptRowSchema) }),
  );
  const turns: { task: string; rows: TranscriptRow[] }[] = [];
  for (const row of page.rows) {
    const task = taskOfRow(row);
    if (task) turns.push({ task, rows: [] });
    else turns.at(-1)?.rows.push(row);
  }
  return turns;
}
