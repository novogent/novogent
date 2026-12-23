import { randomUUID } from "node:crypto";

import type { Actor } from "@novogent/db/audit";
import { groups, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import type { Access } from "../access/access";
import { roomMemberId, seatBotId } from "../live/group-live";
import { companyDirectory, type CompanySource } from "./installations";
import { locateProfile } from "./profile-dispatch";
import { changeSharedBots, PersonNotAllowed } from "./shared";

/** Why a group keeps the Bots it has, for the person to read before trying again. */
export const MEMBERS_ERRORS = {
  /** A Bot works or a turn waits; Hermes changes a group only at rest. */
  GROUP_BUSY: { status: 409 },
  /** Somebody else changed the group meanwhile. */
  GROUP_CHANGED: { status: 409 },
  /** The Bot that takes the group's messages stays until another one does. */
  GROUP_LEAD: { status: 409 },
  /** A Bot on another computer neither joins later nor leaves. */
  GROUP_ELSEWHERE: { status: 409 },
  /** A file lies among the messages a new Bot would be handed, and Hermes would not let it read it. */
  GROUP_FILES: { status: 409 },
  /** Somebody who reads the group may not share one of the new Bots. */
  PERSON_NOT_ALLOWED: { status: 409 },
} as const;
export type MembersProblem = keyof typeof MEMBERS_ERRORS;

export class MembersRefused extends Error {
  constructor(readonly problem: MembersProblem) {
    super(problem);
    this.name = "MembersRefused";
  }
}

const HERMES_SAYS: Readonly<Record<string, MembersProblem>> = {
  room_membership_busy: "GROUP_BUSY",
  room_membership_conflict: "GROUP_CHANGED",
  room_membership_identity: "GROUP_CHANGED",
  room_membership_lead: "GROUP_LEAD",
  room_membership_peer: "GROUP_ELSEWHERE",
};

/** A handle Hermes routes on: plain letters and digits of the Bot's name, else its profile. */
export function handlesFor(
  members: { profileName: string; name: string }[],
  held: readonly string[] = [],
): string[] {
  const taken = new Set(["all", "everyone", ...held.map((handle) => handle.toLowerCase())]);
  return members.map(({ profileName, name }) => {
    const folded = name
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/ı/g, "i")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32);
    const base = /^[a-z0-9]/.test(folded) ? folded : profileName;
    let handle = base;
    for (let n = 2; taken.has(handle); n += 1) handle = `${base}-${n}`;
    taken.add(handle);
    return handle;
  });
}

const botsIn = (room: groups.HermesRoom) => room.members.flatMap((seat) => seatBotId(seat) ?? []);

/** The seats of Bots that join: a returning Bot's own again, a new one's with a free handle. */
async function seatsFor(
  source: CompanySource,
  hub: HermesHub,
  room: groups.HermesRoom,
  joining: readonly string[],
): Promise<groups.RoomSeat[]> {
  if (joining.length === 0) return [];
  const known = new Map((await companyDirectory(source)).bots.map((bot) => [bot.id, bot]));
  const bots = [];
  for (const botId of joining) {
    const bot = known.get(botId);
    if (!bot) throw new ORPCError("NOT_FOUND", { message: "No such Bot." });
    const place = await locateProfile(source, botId);
    if (place.kind === "remote" || place.hub !== hub) throw new MembersRefused("GROUP_ELSEWHERE");
    bots.push(bot);
  }
  const { formerSeats, recentFiles } = await groups.roomPast(hub, room.room_id);
  if (recentFiles) throw new MembersRefused("GROUP_FILES");
  const former = new Map(formerSeats.map((seat) => [seat.member_id, seat]));
  const fresh = bots.filter((bot) => !former.has(roomMemberId(bot.id)));
  const handles = handlesFor(
    fresh,
    [...room.members, ...formerSeats].map((seat) => seat.handle),
  );
  return bots.map((bot) => {
    const memberId = roomMemberId(bot.id);
    return (
      former.get(memberId) ?? {
        member_id: memberId,
        profile: bot.profileName,
        handle: handles[fresh.indexOf(bot)] ?? bot.profileName,
        display_name: bot.name,
      }
    );
  });
}

/**
 * Gives the group exactly these Bots, for somebody who takes part in it and may share each one that
 * joins. The record changes first, so the group never holds a Bot its readers may not share, and
 * is put back to what Hermes holds when Hermes refuses. Throws a `MembersRefused`.
 */
export async function changeRoomMembers(
  source: CompanySource & { access: Access; actor: Actor },
  hub: HermesHub,
  roomId: string,
  wanted: readonly string[],
): Promise<void> {
  const { access, actor, db } = source;
  const { id: by } = access.requirePerson();
  const state = await groups.roomState(hub, roomId);
  const { room, context } = state;
  const held = botsIn(room);
  const joining = wanted.filter((botId) => !held.includes(botId));
  const leaving = room.members.filter((seat) => !wanted.includes(seatBotId(seat) ?? ""));
  if (joining.length === 0 && leaving.length === 0) return;
  if (joining.some((botId) => !access.may(botId, "share")))
    throw new ORPCError("NOT_FOUND", { message: "No such Bot." });
  if (leaving.some((seat) => seat.target?.kind === "peer"))
    throw new MembersRefused("GROUP_ELSEWHERE");
  if (
    context?.routing === "lead" &&
    leaving.some((seat) => seat.member_id === context.lead_member_id)
  )
    throw new MembersRefused("GROUP_LEAD");
  if (state.driver_status?.working) throw new MembersRefused("GROUP_BUSY");
  const seats = [
    ...room.members.filter((seat) => !leaving.includes(seat)),
    ...(await seatsFor(source, hub, room, joining)),
  ];
  const record = (botIds: string[]) =>
    changeSharedBots(db, actor, { id: roomId, from: held, botIds, by });
  await record([...wanted]).catch((error: unknown) => {
    throw error instanceof PersonNotAllowed ? new MembersRefused("PERSON_NOT_ALLOWED") : error;
  });
  try {
    await groups.setRoomMembers(hub, room, randomUUID(), seats);
  } catch (error) {
    // A lost answer can follow a change Hermes made, so the record follows the room, not the call.
    const now = botsIn((await groups.roomState(hub, roomId)).room);
    if (now.length === wanted.length && now.every((botId) => wanted.includes(botId))) return;
    await record(now);
    const problem = error instanceof groups.RoomRefusal ? HERMES_SAYS[error.reason] : undefined;
    throw problem ? new MembersRefused(problem) : error;
  }
}
