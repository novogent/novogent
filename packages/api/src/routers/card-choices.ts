import { call, ORPCError } from "@orpc/server";
import { z } from "zod";

import { standingOf } from "../access/authority";
import { CardGone, CardRefused } from "../company/board";
import {
  ChoiceRefused,
  choicesOn,
  ChoiceStale,
  offerChoices,
  pressChoice,
  type RoutineSwitch,
  undoChoice,
} from "../company/card-choices";
import type { Context } from "../context";
import { protectedProcedure, signature, signedInProcedure } from "../index";
import {
  choiceSetSchema,
  offerChoicesInputSchema,
  pressChoiceInputSchema,
  undoChoiceInputSchema,
} from "../schemas/card-choices";
import { cardIdSchema } from "../schemas/hub";
import { routinesRouter } from "./routines";

// Choices under a Bot's comment on a card (ADR-024). A Bot offers them; only a person presses one,
// on their own device, and it does no more than that person may do by hand.

const stale = {
  /** The card or the routine moved on since the comment, or somebody pressed first. */
  CHOICE_STALE: { status: 409 },
} as const;

function refused(error: unknown): never {
  if (error instanceof CardGone) throw new ORPCError("NOT_FOUND");
  if (error instanceof ChoiceStale || error instanceof CardRefused)
    throw new ORPCError("CHOICE_STALE", { status: 409 });
  if (error instanceof ChoiceRefused)
    throw new ORPCError("BAD_REQUEST", { message: error.message });
  throw error;
}

/** Routines through their own procedures, each Bot's list read once. */
function routinesOf(context: Context): RoutineSwitch {
  const list = (botId: string) =>
    call(routinesRouter.list, { botId }, { context }).then(({ routines }) => routines);
  const lists = new Map<string, ReturnType<typeof list>>();
  return {
    read: async (botId, routineId) => {
      const known = lists.get(botId) ?? list(botId);
      lists.set(botId, known);
      const found = (await known.catch(() => [])).find(({ id }) => id === routineId);
      return found && found.status !== "done"
        ? { name: found.name, on: found.status === "on" }
        : null;
    },
    set: async (botId, routineId, on) => {
      await call(routinesRouter.setOn, { botId, routineId, on }, { context });
    },
  };
}

const askingOf = (context: Parameters<typeof signature>[0] & Parameters<typeof standingOf>[0]) => ({
  actor: context.actor,
  name: signature(context),
  asker: standingOf(context),
});

const setsSchema = z.array(choiceSetSchema);

export const cardChoicesRouter = {
  /** The choices under a card's comments, with where each stands now. */
  list: protectedProcedure
    .input(z.object({ id: cardIdSchema }))
    .output(setsSchema)
    .handler(({ context, input }) =>
      choicesOn(context, input.id, routinesOf(context)).catch(refused),
    ),

  /** For a Bot: writes its comment on a card with one to three choices under it. */
  offer: protectedProcedure
    .input(offerChoicesInputSchema)
    .output(z.object({ id: z.string() }))
    .handler(({ context, input }) => {
      if (context.actor.kind !== "bot") throw new ORPCError("FORBIDDEN");
      return offerChoices(
        context,
        context.actor.id,
        input,
        routinesOf(context),
        standingOf(context),
      ).catch(refused);
    }),

  /** Carries one out for the signed-in person; the others under that comment close with it. */
  press: signedInProcedure
    .input(pressChoiceInputSchema)
    .output(setsSchema)
    .errors(stale)
    .handler(async ({ context, input }) => {
      const routines = routinesOf(context);
      const { id } = context.session.user;
      const cardId = await pressChoice(context, input, id, askingOf(context), routines).catch(
        refused,
      );
      return choicesOn(context, cardId, routinesOf(context));
    }),

  /** Takes a press back while nothing else changed. */
  undo: signedInProcedure
    .input(undoChoiceInputSchema)
    .output(setsSchema)
    .errors(stale)
    .handler(async ({ context, input }) => {
      const cardId = await undoChoice(
        context,
        input.id,
        askingOf(context),
        routinesOf(context),
      ).catch(refused);
      return choicesOn(context, cardId, routinesOf(context));
    }),
};
