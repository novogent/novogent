import { z } from "zod";

import { goalsFor } from "../access/filters";
import { GoalNotFound, goalDesk } from "../company/goals";
import { personProcedure, protectedProcedure } from "../index";
import {
  goalIdSchema,
  goalsStateSchema,
  markGoalInputSchema,
  saveGoalInputSchema,
  saveProjectInputSchema,
} from "../schemas/goals";

// Goals and projects (ADR-024). Every person sets them, since a company's direction is everyone's
// work; each change is an audit entry the superadmin can undo, and it reaches every Bot's prompt.

/** A goal or project that is gone, as the procedure's own error. */
function missing(error: unknown, notFound: () => Error): never {
  if (error instanceof GoalNotFound) throw notFound();
  throw error;
}

const savedSchema = z.object({ id: goalIdSchema, state: goalsStateSchema });

export const goalsRouter = {
  /** Every goal that is not archived: its target, this week's and last week's value, its projects and work. */
  state: protectedProcedure
    .output(goalsStateSchema)
    .handler(async ({ context }) => goalsFor(context.access, await goalDesk(context).state())),

  /**
   * Creates a goal, or changes the one `id` names. `good` is what good means for it in English, for
   * a Bot to say back to the person; null while nobody said which way is better.
   */
  save: protectedProcedure
    .input(saveGoalInputSchema)
    .output(savedSchema.extend({ good: z.string().nullable() }))
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      const desk = goalDesk(context);
      const id = await desk
        .saveGoal(context.actor, input)
        .catch((error: unknown) => missing(error, () => errors.NOT_FOUND()));
      return {
        id,
        state: goalsFor(context.access, await desk.state()),
        good: await desk.saidGood(id),
      };
    }),

  /** Gives a goal a state by hand with a note, in the person's name, or takes it off again. */
  mark: personProcedure
    .input(markGoalInputSchema)
    .output(goalsStateSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      const desk = goalDesk(context);
      await desk
        .markGoal(context.actor, input, context.person.id)
        .catch((error: unknown) => missing(error, () => errors.NOT_FOUND()));
      return goalsFor(context.access, await desk.state());
    }),

  /** Archives a goal: it leaves the screens and the Bots' prompts, and keeps its values and work. */
  archive: protectedProcedure
    .input(z.object({ id: goalIdSchema }))
    .output(goalsStateSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      const desk = goalDesk(context);
      await desk
        .archiveGoal(context.actor, input.id)
        .catch((error: unknown) => missing(error, () => errors.NOT_FOUND()));
      return goalsFor(context.access, await desk.state());
    }),

  /** Creates a project under a goal, or renames the one `id` names. */
  saveProject: protectedProcedure
    .input(saveProjectInputSchema)
    .output(savedSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      const desk = goalDesk(context);
      const id = await desk
        .saveProject(context.actor, input)
        .catch((error: unknown) => missing(error, () => errors.NOT_FOUND()));
      return { id, state: goalsFor(context.access, await desk.state()) };
    }),

  archiveProject: protectedProcedure
    .input(z.object({ id: goalIdSchema }))
    .output(goalsStateSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      const desk = goalDesk(context);
      await desk
        .archiveProject(context.actor, input.id)
        .catch((error: unknown) => missing(error, () => errors.NOT_FOUND()));
      return goalsFor(context.access, await desk.state());
    }),
};
