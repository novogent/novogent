import { isInConversation } from "@novogent/auth/conversations";
import { readSharedOne } from "@novogent/auth/shared-conversations";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import type { Access } from "../access/access";
import type { CompanySource } from "../company/installations";
import { sharedTopic } from "../company/shared";
import { signedInProcedure } from "../index";
import { lookoutDesk, NoSuchNote, type LookoutDesk } from "../lookout/desk";
import {
  lookoutAnswerSchema,
  lookoutChatSchema,
  lookoutDepthSchema,
  lookoutNoteIdSchema,
  lookoutNoteSchema,
} from "../schemas/lookout";

// The lookout's notes beside a chat (rung 1 for the side call: Hermes's own side question on the
// chat's warm agent; the server decides when to ask and what to show). A note is one person's, so
// only that person, signed in, reads or answers it; a Bot never does.

const noteInput = z.object({ id: lookoutNoteIdSchema });

/** The caller's own notes, once they still take part in the conversation the note stands beside. */
async function notesOf(context: SignedIn, id: string): Promise<LookoutDesk> {
  const { db, access, session } = context;
  const desk = lookoutDesk(context);
  const chat = await desk.chatOf(session.user.id, id);
  if (!chat || !(await takesPart(db, access, session.user.id, chat))) refusal(new NoSuchNote());
  return desk;
}

/** An explanation reads the conversation again, so it follows who is in it now. */
async function takesPart(
  db: CompanySource["db"],
  access: Access,
  userId: string,
  { botId, topic }: { botId: string; topic: string | null },
): Promise<boolean> {
  if (topic !== null && (await readSharedOne(db, topic)))
    return (await sharedTopic(db, access, botId, topic)) !== null;
  return access.may(botId, "message") && isInConversation(db, botId, userId, topic);
}
type SignedIn = CompanySource & { access: Access; session: { user: { id: string } } };

/** A note that is not the caller's or no longer shows, as the procedure's error. */
function refusal(error: unknown): never {
  if (error instanceof NoSuchNote)
    throw new ORPCError("NOT_FOUND", { message: "This note no longer shows." });
  throw error;
}

export const lookoutRouter = {
  /** The note that shows the caller beside a chat now, or null. */
  current: signedInProcedure
    .input(lookoutChatSchema)
    .output(lookoutNoteSchema.nullable())
    .handler(async ({ context, input }) =>
      lookoutDesk(context).current(context.session.user.id, input.botId, input.topic ?? null),
    ),

  /** Opens a note to the explanation the check wrote with it; the note keeps showing, opened. */
  open: signedInProcedure
    .input(noteInput)
    .output(lookoutNoteSchema)
    .handler(async ({ context, input }) =>
      (await notesOf(context, input.id)).open(context.session.user.id, input.id).catch(refusal),
    ),

  /**
   * Rewrites a note's explanation more plainly or in more detail. The chat's own agent writes it
   * from the conversation, so it can take a while; `NOT_EXPLAINED` when it gave nothing usable.
   */
  explain: signedInProcedure
    .input(noteInput.extend({ depth: lookoutDepthSchema }))
    .output(lookoutNoteSchema)
    .errors({ NOT_EXPLAINED: { status: 502 } })
    .handler(async ({ context, input, errors }) => {
      const note = await (
        await notesOf(context, input.id)
      )
        .explain(context.session.user.id, input.id, input.depth)
        .catch(refusal);
      if (!note) throw errors.NOT_EXPLAINED();
      return note;
    }),

  /** Answers a note; it stops showing, and the answer shapes which notes the caller gets next. */
  answer: signedInProcedure
    .input(noteInput.extend({ answer: lookoutAnswerSchema }))
    .output(z.object({ ok: z.literal(true) }))
    .handler(async ({ context, input }) => {
      await (
        await notesOf(context, input.id)
      )
        .answer(context.session.user.id, input.id, input.answer)
        .catch(refusal);
      return { ok: true as const };
    }),
};
