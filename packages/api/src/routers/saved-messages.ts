import { ORPCError } from "@orpc/server";
import { z } from "zod";

import {
  changeSaved,
  listSaved,
  orderSaved,
  removeSaved,
  SavedNotFound,
  saveMessage,
  SharingRefused,
  TooManySaved,
} from "../company/saved-messages";
import { signedInProcedure } from "../index";
import {
  changeSavedSchema,
  orderSavedSchema,
  removeSavedSchema,
  savedMessageSchema,
  saveMessageSchema,
} from "../schemas/saved-messages";

async function refused<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof SharingRefused)
      throw new ORPCError("FORBIDDEN", { message: "Only an owner offers a message to everyone." });
    if (error instanceof TooManySaved)
      throw new ORPCError("CONFLICT", { message: "There are too many saved messages." });
    if (error instanceof SavedNotFound)
      throw new ORPCError("NOT_FOUND", { message: "No such saved message." });
    throw error;
  }
}

const done = z.object({ ok: z.boolean() });

/**
 * Messages a person keeps to use again (rung 4: Hermes keeps skills, which a Bot reads by itself,
 * and no text for a person). A client puts one in the message box; no Bot is given any of them, so
 * what an owner offers to everyone never becomes a rule nobody sees.
 */
export const savedRouter = {
  /** The person's own in their order, then those owners offer to everyone. */
  list: signedInProcedure
    .output(z.object({ messages: z.array(savedMessageSchema) }))
    .handler(async ({ context }) => ({
      messages: await listSaved(context.db, context.access, context.session.user.id),
    })),

  save: signedInProcedure
    .input(saveMessageSchema)
    .output(savedMessageSchema)
    .handler(({ context, input }) =>
      refused(saveMessage(context.db, context.access, context.session.user.id, input)),
    ),

  change: signedInProcedure
    .input(changeSavedSchema)
    .output(done)
    .handler(async ({ context, input }) => {
      await refused(changeSaved(context.db, context.access, context.session.user.id, input));
      return { ok: true };
    }),

  order: signedInProcedure
    .input(orderSavedSchema)
    .output(done)
    .handler(async ({ context, input: { ids } }) => {
      await orderSaved(context.db, context.session.user.id, ids);
      return { ok: true };
    }),

  remove: signedInProcedure
    .input(removeSavedSchema)
    .output(done)
    .handler(async ({ context, input: { id } }) => {
      await refused(removeSaved(context.db, context.session.user.id, id));
      return { ok: true };
    }),
};
