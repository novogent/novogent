import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { runMeetingAction } from "../company/ability-dispatch";
import {
  addTasks,
  deleteMeeting,
  forgetWords,
  leaveMeeting,
  meetingCard,
  MeetingNotFound,
  meetingNotes,
  meetingsPage,
  seeMeeting,
  startMeeting,
  upcomingMeetings,
  writeAgain,
} from "../company/meetings";
import { signedInOwnerProcedure, signedInProcedure } from "../index";
import {
  addMeetingTasksSchema,
  meetingBotSchema,
  meetingIdSchema,
  meetingNotesSchema,
  meetingSchema,
  meetingsPageSchema,
  startedMeetingSchema,
  startMeetingSchema,
  upcomingMeetingsSchema,
} from "../schemas/meetings";

// The notes of a Google Meet call. A person starts each one on their own device, never a Bot, and
// only that person reads what comes of it.

const ok = z.object({ ok: z.literal(true) });

/** Someone else's call and one that is gone answer the same. */
const refused = (error: unknown): never => {
  if (error instanceof MeetingNotFound) throw new ORPCError("NOT_FOUND");
  throw error;
};
const done = (work: Promise<void>) => work.then(() => ({ ok: true as const }), refused);

export const meetingsRouter = {
  /** Whether the Bot can take notes in a call, and the person's own calls with it. */
  page: signedInProcedure
    .input(meetingBotSchema)
    .output(meetingsPageSchema)
    .handler(({ context, input, signal }) =>
      meetingsPage(context, context.session.user.id, input.botId, signal),
    ),

  /** The call whose card stands in the person's chat with the Bot: running, or not looked at yet. */
  card: signedInProcedure
    .input(meetingBotSchema)
    .output(meetingSchema.nullable())
    .handler(({ context, input }) => meetingCard(context.db, context.session.user.id, input.botId)),

  /** Brings Hermes's meeting plugin and its browser to the Bot, by an owner's press. */
  setUp: signedInOwnerProcedure
    .input(meetingBotSchema)
    .output(ok)
    .handler(({ context, input }) =>
      done(runMeetingAction(context, input.botId, { op: "setUp" }).then(() => undefined)),
    ),

  /** The Google Meet calls of the next day in the person's own calendar. */
  upcoming: signedInProcedure
    .input(meetingBotSchema)
    .output(upcomingMeetingsSchema)
    .handler(({ context, input, signal }) =>
      upcomingMeetings(context, context.session.user.id, input.botId, signal),
    ),

  /** Sends the Bot to one call, where it says that it takes notes before it does. */
  start: signedInProcedure
    .input(startMeetingSchema)
    .output(startedMeetingSchema)
    .handler(({ context, input }) => startMeeting(context, context.session.user.id, input)),

  /** Takes the Bot out of the call. */
  leave: signedInProcedure
    .input(meetingIdSchema)
    .output(ok)
    .handler(({ context, input }) =>
      done(leaveMeeting(context, context.session.user.id, input.id)),
    ),

  /** One call with its notes, and its words while they are kept. */
  get: signedInProcedure
    .input(meetingIdSchema)
    .output(meetingNotesSchema)
    .handler(({ context, input }) =>
      meetingNotes(context.db, context.session.user.id, input.id).catch(refused),
    ),

  /** Closes the card of an ended call in the chat. */
  seen: signedInProcedure
    .input(meetingIdSchema)
    .output(ok)
    .handler(({ context, input }) =>
      done(seeMeeting(context.db, context.session.user.id, input.id)),
    ),

  /** Writes the notes after they failed. */
  write: signedInProcedure
    .input(meetingIdSchema)
    .output(ok)
    .handler(({ context, input }) => done(writeAgain(context, context.session.user.id, input.id))),

  /** Makes cards of the tasks the person chose. */
  addTasks: signedInProcedure
    .input(addMeetingTasksSchema)
    .output(ok)
    .handler(({ context, input }) => done(addTasks(context, context.session.user.id, input))),

  /** Deletes the words of a call before their time. */
  forgetWords: signedInProcedure
    .input(meetingIdSchema)
    .output(ok)
    .handler(({ context, input }) =>
      done(forgetWords(context.db, context.session.user.id, input.id)),
    ),

  /** Deletes a call with its notes and words. */
  delete: signedInProcedure
    .input(meetingIdSchema)
    .output(ok)
    .handler(({ context, input }) =>
      done(deleteMeeting(context, context.session.user.id, input.id)),
    ),
};
