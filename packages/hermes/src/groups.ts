import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { z } from "zod";

import type { BotConnection } from "./connection";
import type { HermesHub } from "./hub";
import { hermesProcessEnv } from "./install";
import { assertProfileName } from "./profile-name";
import { transcriptRowSchema, type TranscriptRow } from "./schemas";

// Group chats are Hermes's hosted rooms (`groups.*` on the shared gateway, served at 0.23.4). A room
// lives in the store of the profile whose connection created it; Novogent makes every room on the
// main Bot's connection, so one `groups.list` there lists them all. A connection bound to one
// profile seats only that profile and the ones its `hosted_rooms.profiles` config names, so a
// room's members get an entry there before the room is made (`seatMembers`). Each member answers in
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

const roomMemberSchema = z.object({
  member_id: z.string(),
  profile: z.string(),
  handle: z.string(),
  display_name: z.string().nullish(),
  target: z.object({ kind: z.enum(["local", "peer"]), profile: z.string() }).nullish(),
});

const roomSchema = z.object({
  room_id: z.string(),
  name: z.string(),
  members: z.array(roomMemberSchema),
  created_at: z.number(),
  updated_at: z.number().nullish(),
  latest_seq: z.number().nullish(),
  disbanded_at: z.number().nullish(),
});
export type HermesRoom = z.infer<typeof roomSchema>;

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

export interface NewRoomMember {
  /** The permanent seat in the room log, independent of the profile name used for execution. */
  memberId: string;
  profile: string;
  handle: string;
  name: string;
}

/** Makes a room with a fixed roster of 2 to 6 Bots. `roomId` is the caller's and never reused. */
export async function createRoom(
  hub: HermesHub,
  input: { roomId: string; name: string; members: NewRoomMember[] },
): Promise<HermesRoom> {
  for (const member of input.members) assertProfileName(member.profile);
  await seatMembers(
    hub,
    input.members.map((member) => member.profile),
  );
  const { room } = await refusing(() =>
    owner(hub).call(
      "groups.create",
      {
        room_id: input.roomId,
        name: input.name,
        members: input.members.map((member) => ({
          member_id: member.memberId,
          profile: member.profile,
          handle: member.handle,
          display_name: member.name,
        })),
      },
      z.object({ room: roomSchema }),
    ),
  );
  return room;
}

/** The room with its settings and, while Hermes runs it, who works, what waits and what failed. */
export function roomState(hub: HermesHub, roomId: string): Promise<HermesRoomState> {
  return reading(() => owner(hub).call("groups.state", { room_id: roomId }, stateSchema));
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
  const names = new Set(["all", "everyone"]);
  for (const member of state.room.members) names.add(member.handle.toLowerCase());
  for (const [, name = ""] of text.matchAll(MENTION))
    if (names.has(name.toLowerCase())) return ROOM_THREAD;
  return `topic-${eventId}`;
}

/**
 * Posts the person's message. `eventId` is the idempotency key: the same id sent again (a retry
 * after a dropped answer) is the same message, never a second one.
 */
export async function sendToRoom(
  hub: HermesHub,
  state: HermesRoomState,
  input: { eventId: string; text: string },
): Promise<{ seq: number }> {
  const result = await refusing(() =>
    owner(hub).call(
      "groups.send",
      {
        room_id: state.room.room_id,
        event_id: input.eventId,
        payload: { text: input.text, thread_id: threadFor(state, input.text, input.eventId) },
      },
      z.object({ event: z.object({ seq: z.number() }) }),
    ),
  );
  return { seq: result.event.seq };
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
      { room_id: roomId, event_id: eventId, name },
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
): Promise<void> {
  await refusing(() =>
    owner(hub).call(
      "groups.context",
      {
        room_id: roomId,
        event_id: input.eventId,
        purpose: input.purpose,
        notes: input.notes,
        routing: input.routing,
        lead_member_id: input.routing === "lead" ? (input.lead ?? "") : "",
      },
      z.unknown(),
    ),
  );
}

/** Ends the room for good; its members' Bots and their own chats stay. */
export async function disbandRoom(hub: HermesHub, roomId: string): Promise<void> {
  await refusing(() => owner(hub).call("groups.disband", { room_id: roomId }, z.unknown()));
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
          resolved_id: z.string().nullish(),
        }),
      ),
    }),
  );
  const row = sessions.find((session) => session.title === title);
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
