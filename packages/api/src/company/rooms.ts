import { aloneUntil, solePerson } from "@novogent/auth/conversations";
import {
  readShared,
  readSharedOne,
  type SharedConversation,
} from "@novogent/auth/shared-conversations";
import type { Database } from "@novogent/db";
import { botBinding } from "@novogent/db/schema/installations";
import { groups, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { and, inArray, isNull } from "drizzle-orm";

import type { Access } from "../access/access";
import type { Context } from "../context";
import { seatBotId } from "../live/group-live";
import { GROUP_ID_PATTERN } from "../schemas/group-id";
import { runRoomCopyAction } from "./ability-dispatch";
import type { CompanySource } from "./installations";
import { takesPart } from "./shared";

export const noSuchGroup = () => new ORPCError("NOT_FOUND", { message: "No such group." });

/** Hermes's refusal of a room call, as the client's translated errors know it. */
export async function inRoom<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (groups.isRoomGone(error)) throw noSuchGroup();
    if (error instanceof groups.RoomRefusal) {
      if (error.reason === "unseatable")
        throw new ORPCError("PRECONDITION_FAILED", { message: "A Bot cannot join a group here." });
      if (error.reason === "runtime_coordination_required")
        throw new ORPCError("SERVICE_UNAVAILABLE", { message: "Hermes cannot run groups now." });
      if (error.reason === "invalid_params")
        throw new ORPCError("BAD_REQUEST", { message: "Hermes refused the group's change." });
      throw new ORPCError("CONFLICT", { message: "The group moved on meanwhile." });
    }
    throw error;
  }
}

/** A room as Hermes holds it, which names its Bots and no people. */
export interface Room {
  id: string;
  /** Null for a seat no Bot of the company holds. */
  botIds: readonly (string | null)[];
  /** ms. */
  createdAt: number;
}

/**
 * The rooms among `rooms` the caller takes part in, with the record of who else does. A room nobody
 * recorded, which Hermes or an earlier Novogent made, has no record (null) and opens only for
 * somebody who was alone with every Bot in it when it was made.
 */
export async function openRooms(
  db: Database,
  access: Access,
  rooms: readonly Room[],
): Promise<ReadonlyMap<string, SharedConversation | null>> {
  const open = new Map<string, SharedConversation | null>();
  const { person } = access;
  if (!person) return open;
  const known = await readShared(
    db,
    rooms.map(({ id }) => id),
  );
  const alone = (await solePerson(db)) === person.id;
  for (const { id, botIds, createdAt } of rooms) {
    const recorded = known.get(id);
    if (recorded) {
      if (takesPart(access, recorded)) open.set(id, recorded);
      continue;
    }
    const seats = botIds.flatMap((botId) => (botId && access.may(botId, "share") ? [botId] : []));
    if (seats.length === 0 || seats.length !== botIds.length) continue;
    const until = await Promise.all(seats.map((botId) => aloneUntil(db, botId, person.id)));
    if (alone || until.every((at) => createdAt < at)) open.set(id, null);
  }
  return open;
}

/** The room a call names, for a caller who takes part in it; to anyone else it does not exist. */
export async function roomFor(
  { access, db }: { access: Access } & Pick<CompanySource, "db">,
  hub: HermesHub,
  roomId: string,
): Promise<groups.HermesRoomState> {
  const state = await inRoom(() => groups.roomState(hub, roomId));
  const { room } = state;
  const open = await openRooms(db, access, [
    {
      id: roomId,
      botIds: room.members.map((seat) => seatBotId(seat) ?? null),
      createdAt: room.created_at * 1000,
    },
  ]);
  if (!open.has(roomId)) throw noSuchGroup();
  return state;
}

/**
 * Whether a Bot's call comes from its own turn in the group: Hermes runs a member's turns in one
 * session of its own, which the Bot cannot choose and nobody else writes in.
 */
export async function holdsSeat(source: Context, groupId: unknown): Promise<boolean> {
  const { bot } = source;
  if (!bot?.session || typeof groupId !== "string" || !GROUP_ID_PATTERN.test(groupId)) return false;
  const { room } = await inRoom(async () => groups.roomState(await source.hermes(), groupId));
  if (room.disbanded_at != null) return false;
  if (!room.members.some((member) => seatBotId(member) === bot.profile)) return false;
  const read = await runRoomCopyAction(source, bot.profile, {
    op: "seat",
    room: groupId,
    session: bot.session,
  });
  return read.op === "seat" && read.held;
}

/** Refuses a room the caller takes no part in, asking Hermes about it only when nobody recorded it. */
export async function requireRoom(
  source: { access: Access } & Pick<CompanySource, "db" | "hermes">,
  roomId: string,
): Promise<void> {
  const recorded = await readSharedOne(source.db, roomId);
  if (!recorded) await roomFor(source, await source.hermes(), roomId);
  else if (recorded.kind !== "group" || !takesPart(source.access, recorded)) throw noSuchGroup();
}

/**
 * Refuses anyone who may not delete the group. Its host does. Once one of its Bots is gone the group
 * opens for nobody, so its host or an owner may still end it, without reading it. A Bot on another
 * computer ends none for them, because that computer says itself whose turn it runs.
 */
export async function requireEnding(
  source: { access: Access } & Pick<CompanySource, "db" | "hermes">,
  roomId: string,
): Promise<void> {
  const { access, db } = source;
  const { person } = access;
  if (!person) throw noSuchGroup();
  const recorded = await readSharedOne(db, roomId);
  if (recorded?.kind === "group" && (await lostBot(db, [recorded])).has(roomId)) {
    if (endsClosed(access, recorded)) return;
    throw noSuchGroup();
  }
  await requireRoom(source, roomId);
  if (recorded && recorded.host !== person.id)
    throw new ORPCError("FORBIDDEN", { message: "Only whoever started the group deletes it." });
}

/**
 * The groups among `roomIds` that lost a Bot and that the caller may end (`requireEnding`). This
 * opens none of them: nothing said in one may be shown to anyone.
 */
export async function closedRooms(
  db: Database,
  access: Access,
  roomIds: readonly string[],
): Promise<ReadonlySet<string>> {
  if (!access.person || access.away) return new Set();
  const recorded = [...(await readShared(db, roomIds)).values()];
  return lostBot(
    db,
    recorded.filter((each) => each.kind === "group" && endsClosed(access, each)),
  );
}

const endsClosed = (access: Access, { host }: SharedConversation): boolean =>
  access.person !== null && !access.away && (access.owner || host === access.person.id);

/** The groups a Bot of which was removed, with its computer or alone; one on a paused one was not. */
async function lostBot(
  db: Database,
  recorded: readonly SharedConversation[],
): Promise<ReadonlySet<string>> {
  if (recorded.length === 0) return new Set();
  const named = [...new Set(recorded.flatMap(({ botIds }) => botIds))];
  const rows = await db
    .select({ botId: botBinding.botId })
    .from(botBinding)
    .where(and(inArray(botBinding.botId, named), isNull(botBinding.retiredAt)));
  const standing = new Set(rows.map(({ botId }) => botId));
  return new Set(
    recorded.flatMap(({ id, botIds }) => (botIds.every((bot) => standing.has(bot)) ? [] : [id])),
  );
}
