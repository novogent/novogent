import { randomUUID } from "node:crypto";

import { readSharedOne } from "@novogent/auth/shared-conversations";
import { BotConnection, groups, labelled, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import type { Context } from "../context";
import { addLine } from "../company/group-lines";
import { hold, release } from "../company/group-holds";
import { companyBot } from "../company/identity";
import { inRoom, noSuchGroup } from "../company/rooms";
import { AUDIENCE_ERROR, sameAudience } from "../company/shared";
import { refuseTypedFiles } from "../files/refs";
import { protectedProcedure, signedInProcedure, type Caller } from "../index";
import { groupLive, seatBotId, toGroupStatus } from "../live/group-live";
import { botIdSchema } from "../schemas/bots";
import {
  GROUP_TEXT_MAX,
  groupHoldSchema,
  groupIdSchema,
  groupMessageIdSchema,
} from "../schemas/groups";
import { personId } from "../schemas/person";
import { audienceRevisionSchema } from "../schemas/shared";

const turnInput = z.object({ groupId: groupIdSchema, botId: botIdSchema });
const okSchema = z.object({ ok: z.boolean() });

/** The Bot's turn ended or began before the call reached it. */
const TURN_ERROR = {
  TURN_MOVED: { status: 409, message: "The Bot's turn changed meanwhile." },
} as const;

/** The group as it stands and the Bot's seat in it, for a Bot whose turns this computer runs. */
async function seatOf(context: Context, groupId: string, botId: string) {
  const hub = await context.hermes();
  const state = await inRoom(() => groups.roomState(hub, groupId));
  const seat = state.room.members.find((member) => seatBotId(member) === botId);
  if (!seat) throw noSuchGroup();
  if (seat.target?.kind === "peer")
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "This Bot works on another computer, which takes no such change from here.",
    });
  if (!(await readSharedOne(context.db, groupId)))
    throw new ORPCError("PRECONDITION_FAILED", { message: "This group keeps no such change." });
  const running = toGroupStatus(state).activity.some(
    (row) => row.botId === botId && row.state !== "queued",
  );
  return { hub, state, seat, running, after: state.room.latest_seq ?? 0 };
}

/** The member's running turn, corrected; `refused` when it runs none. */
async function correct(
  hub: HermesHub,
  groupId: string,
  botId: string,
  text: string,
  how: "steer" | "redirect",
) {
  const bot = companyBot(hub, botId);
  const copy = await groups.findMemberCopy(bot, groupId);
  return copy ? groups.correctMember(bot, copy, text, how) : "refused";
}

/** Lets the quiet Bots a message names speak again, before it reaches them. */
export async function letSpeak(
  context: Context & Pick<Caller, "access">,
  hub: HermesHub,
  room: groups.HermesRoom,
  handles: readonly string[],
): Promise<void> {
  const { id: userId, name } = context.access.requirePerson();
  for (const seat of room.members) {
    const botId = seatBotId(seat);
    if (!botId || !handles.includes(seat.handle.toLowerCase())) continue;
    await speakAgain(context, hub, room, { botId, userId, name });
  }
}

async function speakAgain(
  context: Context,
  hub: HermesHub,
  room: groups.HermesRoom,
  { botId, userId, name }: { botId: string; userId: string; name: string },
): Promise<void> {
  const conversation = room.room_id;
  if (!(await release(context.db, hub, { conversation, botId, kind: "quiet" }))) return;
  const line = await addLine(context.db, {
    conversation,
    id: `unquieted-${randomUUID()}`,
    after: room.latest_seq ?? 0,
    kind: "unquieted",
    userId,
    name,
    botId,
  });
  groupLive(hub, conversation, context).show([line]);
}

/** One Bot's part in a group's round, while the others go on. */
export const groupTurns = {
  /**
   * Holds one Bot back: `stop` ends the turn it runs, `skip` leaves out its next one, `quiet` keeps
   * it from every turn until a person names it. A stop is done once its turn left the group's log.
   */
  hold: protectedProcedure
    .input(turnInput.extend({ hold: groupHoldSchema }))
    .output(okSchema)
    .errors(TURN_ERROR)
    .handler(async ({ context, input, errors }) => {
      const { id: userId, name } = context.access.requirePerson();
      const { groupId, botId, hold: kind } = input;
      const { hub, seat, running, after } = await seatOf(context, groupId, botId);
      if ((kind === "stop" && !running) || (kind === "skip" && running)) throw errors.TURN_MOVED();
      const live = groupLive(hub, groupId, context);
      // It ends a stop or a skip once the log shows it, also with nobody looking at the group.
      await inRoom(() => live.start());
      const row = {
        conversation: groupId,
        botId,
        kind,
        profile: seat.profile,
        userId,
        name,
        after,
      };
      const added = await hold(context.db, hub, row);
      if (kind === "stop") {
        const note = `${labelled({ id: personId(userId), name }, "")} stopped you in this group. Write nothing more: end with exactly "(pass)".`;
        // A turn that takes no words now, or only just starts, still ends at its next request.
        const cut = await correct(hub, groupId, botId, note, "redirect").catch(() => "declined");
        if (cut === "refused" && !(await seatOf(context, groupId, botId)).running) {
          // It had ended by itself, so nothing is left for the hold to end.
          await release(context.db, hub, { conversation: groupId, botId, kind });
          void live.refresh();
          throw errors.TURN_MOVED();
        }
      }
      if (kind === "quiet" && added)
        live.show([
          await addLine(context.db, {
            conversation: groupId,
            id: `quieted-${randomUUID()}`,
            after,
            kind: "quieted",
            userId,
            name,
            botId,
          }),
        ]);
      void live.refresh();
      return { ok: true };
    }),

  /** Lets a quiet Bot take its turns again, or gives a skipped one its next turn back. */
  release: protectedProcedure
    .input(turnInput.extend({ hold: groupHoldSchema.extract(["skip", "quiet"]) }))
    .output(okSchema)
    .handler(async ({ context, input: { groupId, botId, hold: kind } }) => {
      const { id: userId, name } = context.access.requirePerson();
      const { hub, state } = await seatOf(context, groupId, botId);
      if (kind === "quiet") await speakAgain(context, hub, state.room, { botId, userId, name });
      else await release(context.db, hub, { conversation: groupId, botId, kind });
      void groupLive(hub, groupId, context).refresh();
      return { ok: true };
    }),

  /**
   * Says a message into the turn one Bot runs, which reads it at its next step; the others read it
   * with the next message to them. `TURN_MOVED` when the turn no longer took it, and nothing is kept.
   */
  tell: signedInProcedure
    .input(
      turnInput.extend({
        id: groupMessageIdSchema,
        text: z.string().trim().min(1).max(GROUP_TEXT_MAX),
        audience: audienceRevisionSchema.optional(),
      }),
    )
    .output(z.object({ seq: z.number() }))
    .errors({ ...TURN_ERROR, ...AUDIENCE_ERROR })
    .handler(async ({ context, input, errors }) => {
      const { id: userId, name } = context.access.requirePerson();
      const { groupId, botId, text } = input;
      refuseTypedFiles(context.access, text);
      const { hub, running, after } = await seatOf(context, groupId, botId);
      if (!running) throw errors.TURN_MOVED();
      if (!(await sameAudience(context.db, groupId, input.audience, userId)))
        throw errors.AUDIENCE_CHANGED();
      const said = labelled({ id: personId(userId), name }, BotConnection.words.typed(text));
      if ((await correct(hub, groupId, botId, said, "steer")) !== "taken")
        throw errors.TURN_MOVED();
      const line = await addLine(context.db, {
        conversation: groupId,
        id: groups.roomEventId(input.id),
        after,
        kind: "said",
        userId,
        name,
        botId,
        text,
        told: false,
      });
      groupLive(hub, groupId, context).show([line]);
      return { seq: line.seq };
    }),
};
