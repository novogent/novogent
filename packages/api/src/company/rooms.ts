import { aloneUntil, solePerson } from "@novogent/auth/conversations";
import {
  readShared,
  readSharedOne,
  type SharedConversation,
} from "@novogent/auth/shared-conversations";
import type { Database } from "@novogent/db";
import { groups, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import type { Access } from "../access/access";
import { seatBotId } from "../live/group-live";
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

/** Refuses a room the caller takes no part in, asking Hermes about it only when nobody recorded it. */
export async function requireRoom(
  source: { access: Access } & Pick<CompanySource, "db" | "hermes">,
  roomId: string,
): Promise<void> {
  const recorded = await readSharedOne(source.db, roomId);
  if (!recorded) await roomFor(source, await source.hermes(), roomId);
  else if (recorded.kind !== "group" || !takesPart(source.access, recorded)) throw noSuchGroup();
}
