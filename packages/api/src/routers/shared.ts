import { accessChanged, claimAsOwnerIn } from "@novogent/auth/bot-access";
import { addPeopleIn, endPartIn, readSharedOne } from "@novogent/auth/shared-conversations";
import type { Tx } from "@novogent/db/audit";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import type { Access } from "../access/access";
import { peopleFor, peopleToAdd, takesPart } from "../company/shared";
import type { Context } from "../context";
import { protectedProcedure, signedInProcedure } from "../index";
import { groupLive, groupsWatch } from "../live/group-live";
import { participantSchema } from "../schemas/participant";
import { pickedBotsSchema, pickedPeopleSchema, sharedIdSchema } from "../schemas/shared";

const ok = z.object({ ok: z.boolean() });

/** The conversation, for its host alone. */
async function hosted(db: Pick<Tx, "select">, access: Access, id: string) {
  const found = await readSharedOne(db, id);
  if (!found || !takesPart(access, found))
    throw new ORPCError("NOT_FOUND", { message: "No such conversation." });
  if (found.host !== access.requirePerson().id)
    throw new ORPCError("FORBIDDEN", {
      message: "Only whoever started the conversation adds people to it.",
    });
  return found;
}

/** Shows everyone in it at once who reads it now. */
async function readersChanged(
  context: Pick<Context, "db" | "hermes">,
  id: string,
  kind: "group" | "topic",
): Promise<void> {
  accessChanged(context.db);
  if (kind !== "group") return;
  const hub = await context.hermes();
  void groupLive(hub, id, context).refresh();
  void groupsWatch(hub, context.db).refresh();
}

/**
 * Who takes part in a conversation with several people, a group or a topic. Whoever comes in later
 * reads it from its first message on, so only its host adds somebody, in person.
 */
export const sharedRouter = {
  /** The people who may be brought into a conversation with every one of the Bots. */
  people: protectedProcedure
    .input(z.object({ botIds: pickedBotsSchema }))
    .output(z.array(participantSchema))
    .handler(async ({ context, input }) =>
      peopleFor(context.db, input.botIds, context.access.requirePerson().id),
    ),

  /** The people its host may still add to a conversation. */
  addable: signedInProcedure
    .input(z.object({ id: sharedIdSchema }))
    .output(z.array(participantSchema))
    .handler(async ({ context, input }) =>
      peopleToAdd(context.db, await hosted(context.db, context.access, input.id)),
    ),

  /** Adds people to a conversation that goes on; they read all of it. */
  add: signedInProcedure
    .input(z.object({ id: sharedIdSchema, people: pickedPeopleSchema.min(1) }))
    .output(ok)
    .errors({ PERSON_NOT_ALLOWED: { status: 409 } })
    .handler(async ({ context, input: { id, people }, errors }) => {
      const kind = await context.db.transaction(
        async (tx) => {
          const found = await hosted(tx, context.access, id);
          const allowed = new Set(
            [...found.people, ...(await peopleToAdd(tx, found))].map((person) => person.id),
          );
          if (people.some((userId) => !allowed.has(userId))) throw errors.PERSON_NOT_ALLOWED();
          for (const userId of people) await claimAsOwnerIn(tx, userId, found.botIds);
          await addPeopleIn(tx, context.actor, { id, people, by: context.session.user.id });
          return found.kind;
        },
        { behavior: "immediate" },
      );
      await readersChanged(context, id, kind);
      return { ok: true };
    }),

  /** Takes a person out of a conversation, which its host does, or leaves it. */
  remove: signedInProcedure
    .input(z.object({ id: sharedIdSchema, userId: z.string().min(1).max(200) }))
    .output(ok)
    .handler(async ({ context, input: { id, userId } }) => {
      const me = context.session.user.id;
      const ended = await context.db.transaction(
        async (tx) => {
          const found = await readSharedOne(tx, id);
          if (!found || !takesPart(context.access, found))
            throw new ORPCError("NOT_FOUND", { message: "No such conversation." });
          if (userId !== me && found.host !== me)
            throw new ORPCError("FORBIDDEN", {
              message: "Only whoever started the conversation takes others out of it.",
            });
          if (found.people.length === 1)
            throw new ORPCError("CONFLICT", { message: "Nobody else is in the conversation." });
          const done = await endPartIn(tx, context.actor, { id, userId, by: me });
          return { of: done ? found.kind : null };
        },
        { behavior: "immediate" },
      );
      if (ended.of) await readersChanged(context, id, ended.of);
      return { ok: ended.of !== null };
    }),
};
