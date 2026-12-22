import { accessChanged } from "@novogent/auth/bot-access";
import { endPartIn, readSharedOne } from "@novogent/auth/shared-conversations";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { peopleFor, takesPart } from "../company/shared";
import { protectedProcedure, signedInProcedure } from "../index";
import { groupLive, groupsWatch } from "../live/group-live";
import { participantSchema } from "../schemas/participant";
import { pickedBotsSchema, sharedIdSchema } from "../schemas/shared";

const ok = z.object({ ok: z.boolean() });

/**
 * Who takes part in a conversation with several people, a group or a topic. Nobody is added to one:
 * whoever wants more people in starts a new conversation, so nobody reads what was said before.
 */
export const sharedRouter = {
  /** The people who may be brought into a conversation with every one of the Bots. */
  people: protectedProcedure
    .input(z.object({ botIds: pickedBotsSchema }))
    .output(z.array(participantSchema))
    .handler(async ({ context, input }) =>
      peopleFor(context.db, input.botIds, context.access.requirePerson().id),
    ),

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
      if (ended.of) {
        accessChanged(context.db);
        if (ended.of === "group") {
          const hub = await context.hermes();
          // The people left see at once who reads the group now.
          void groupLive(hub, id, context).refresh();
          void groupsWatch(hub, context.db).refresh();
        }
      }
      return { ok: ended.of !== null };
    }),
};
