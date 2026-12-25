import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { PutOffTimeRefused } from "../company/put-off";
import { requireRoom } from "../company/rooms";
import { inChat, sameAudience } from "../company/shared";
import { signedInProcedure } from "../index";
import {
  LaterFileGone,
  LaterNotFound,
  LaterOnItsWay,
  LaterRefused,
  NoRoomForFiles,
  TooManyLater,
} from "../later/desk";
import { laterDesk } from "../later/send";
import { conversationPlace } from "../schemas/conversation";
import {
  attachLaterSchema,
  changeLaterSchema,
  laterFileSchema,
  laterIdSchema,
  laterMessageSchema,
  laterProblemSchema,
  sendLaterNowSchema,
  setLaterSchema,
} from "../schemas/later";

const okSchema = z.object({ ok: z.boolean() });

async function refused<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof PutOffTimeRefused)
      throw new ORPCError("BAD_REQUEST", { message: "Pick a time within the next month." });
    if (error instanceof LaterRefused || error instanceof LaterFileGone)
      throw new ORPCError("BAD_REQUEST", { message: error.message });
    if (error instanceof TooManyLater)
      throw new ORPCError("TOO_MANY", { status: 409, message: "Too many messages wait already." });
    if (error instanceof NoRoomForFiles)
      throw new ORPCError("PAYLOAD_TOO_LARGE", {
        message: "The waiting files take too much room.",
      });
    if (error instanceof LaterOnItsWay)
      throw new ORPCError("CONFLICT", { message: "The message is already on its way." });
    if (error instanceof LaterNotFound)
      throw new ORPCError("NOT_FOUND", { message: "No such message." });
    throw error;
  }
}

/**
 * Messages a person wrote to be sent at a time they picked (rung 5: Hermes has no queue with a
 * time, and its cron starts a separate run). They are the writer's only: no Bot and nobody else in
 * the chat hears of one before it goes, and it then goes through the chat's own send.
 */
export const laterRouter = {
  /** The caller's messages that wait, went late or could not go, the next first. */
  list: signedInProcedure
    .output(z.object({ messages: z.array(laterMessageSchema) }))
    .handler(async ({ context }) => ({
      messages: await laterDesk(context).list(context.session.user.id),
    })),

  /** Keeps a file for a message `set` names next; one no message takes goes after an hour. */
  attach: signedInProcedure
    .input(attachLaterSchema)
    .output(laterFileSchema)
    .handler(async ({ context, input: { file } }) => {
      if (file.size === 0) throw new ORPCError("BAD_REQUEST", { message: "The file is empty." });
      return refused(laterDesk(context).attach(context.session.user.id, file));
    }),

  set: signedInProcedure
    .input(setLaterSchema)
    .output(laterMessageSchema)
    .errors({ AUDIENCE_CHANGED: { status: 409 } })
    .handler(async ({ context, input, errors }) => {
      const userId = context.session.user.id;
      const place = conversationPlace(input.chat);
      if (place?.kind === "group") await requireRoom(context, place.groupId);
      // A person's first message to a Bot may wait too, before they have a conversation with it.
      else if (
        !place ||
        !(place.topic === null
          ? context.access.may(place.botId, "message")
          : await inChat(context.db, context.access, { ...place, userId }))
      )
        throw new ORPCError("NOT_FOUND", { message: "No such conversation." });
      const shared = place.kind === "group" ? place.groupId : place.topic;
      if (!(await sameAudience(context.db, shared, input.audience, userId)))
        throw errors.AUDIENCE_CHANGED();
      return refused(laterDesk(context).set(userId, input));
    }),

  change: signedInProcedure
    .input(changeLaterSchema)
    .output(laterMessageSchema)
    .handler(({ context, input: { id, ...change } }) =>
      refused(laterDesk(context).change(context.session.user.id, id, change)),
    ),

  /** `problem` says why it did not go; it then stays as it was. */
  sendNow: signedInProcedure
    .input(sendLaterNowSchema)
    .output(z.object({ problem: laterProblemSchema.nullable() }))
    .handler(async ({ context, input: { id, audience } }) => ({
      problem: await refused(laterDesk(context).sendNow(context.session.user.id, id, audience)),
    })),

  /** Takes one back, or closes the word that it went late. `restore` brings it back for an hour. */
  remove: signedInProcedure
    .input(laterIdSchema)
    .output(okSchema)
    .handler(async ({ context, input: { id } }) => {
      await refused(laterDesk(context).take(context.session.user.id, id, true));
      return { ok: true };
    }),

  restore: signedInProcedure
    .input(laterIdSchema)
    .output(okSchema)
    .handler(async ({ context, input: { id } }) => {
      await refused(laterDesk(context).take(context.session.user.id, id, false));
      return { ok: true };
    }),
};
