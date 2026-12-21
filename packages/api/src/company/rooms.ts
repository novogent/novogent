import { groups, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import type { Access } from "../access/access";
import { seesRoom } from "../access/filters";
import { seatBotId } from "../live/group-live";

const noSuchGroup = () => new ORPCError("NOT_FOUND", { message: "No such group." });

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

/** The room a call names, for a caller who takes part in it; to anyone else it does not exist. */
export async function roomFor(
  { access }: { access: Access },
  hub: HermesHub,
  roomId: string,
): Promise<groups.HermesRoomState> {
  const state = await inRoom(() => groups.roomState(hub, roomId));
  const seats = state.room.members.map((seat) => ({ botId: seatBotId(seat) ?? null }));
  if (!seesRoom(access, seats)) throw noSuchGroup();
  return state;
}
