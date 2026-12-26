import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { reminderDesk, ReminderNotFound, TooManyReminders } from "../company/reminders";
import { PutOffTimeRefused } from "../company/put-off";
import { requireRoom } from "../company/rooms";
import { inNamedChat } from "../company/shared";
import { signedInProcedure } from "../index";
import { conversationPlace } from "../schemas/conversation";
import {
  doneReminderSchema,
  moveReminderSchema,
  reminderSchema,
  setReminderSchema,
} from "../schemas/reminders";

async function refused<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof PutOffTimeRefused)
      throw new ORPCError("BAD_REQUEST", { message: "Pick a time within the next month." });
    if (error instanceof TooManyReminders)
      throw new ORPCError("CONFLICT", { message: "There are too many open reminders." });
    if (error instanceof ReminderNotFound)
      throw new ORPCError("NOT_FOUND", { message: "No such reminder." });
    throw error;
  }
}

/**
 * Messages a person asked to be reminded of (rung 5: Hermes times routines, which start a Bot, and
 * keeps nothing for one person alone). They are theirs only, and a Bot is never told.
 */
export const remindersRouter = {
  /** The open ones, the next first; those whose time came are for For you. */
  list: signedInProcedure
    .output(z.object({ reminders: z.array(reminderSchema) }))
    .handler(async ({ context }) => ({
      reminders: await reminderDesk(context.db).list(context.access),
    })),

  set: signedInProcedure
    .input(setReminderSchema)
    .output(reminderSchema)
    .handler(async ({ context, input }) => {
      const place = conversationPlace(input.chat);
      if (place?.kind === "group") await requireRoom(context, place.groupId);
      else if (
        !place ||
        !(await inNamedChat(context.db, context.access, {
          ...place,
          userId: context.session.user.id,
        }))
      )
        throw new ORPCError("NOT_FOUND", { message: "No such conversation." });
      return refused(reminderDesk(context.db).set(context.session.user.id, input));
    }),

  move: signedInProcedure
    .input(moveReminderSchema)
    .output(reminderSchema)
    .handler(({ context, input: { id, remindAt } }) =>
      refused(reminderDesk(context.db).move(context.session.user.id, id, remindAt)),
    ),

  done: signedInProcedure
    .input(doneReminderSchema)
    .output(reminderSchema)
    .handler(({ context, input: { id, done } }) =>
      refused(reminderDesk(context.db).done(context.session.user.id, id, done)),
    ),
};
