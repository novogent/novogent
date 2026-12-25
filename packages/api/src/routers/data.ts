import { standingOf } from "../access/authority";
import { viewerOf } from "../apps/audience";
import { DatasetNotFound, datasetDesk } from "../company/data";
import { protectedProcedure } from "../index";
import { datasetRefSchema, datasetsSchema, saveDatasetInputSchema } from "../schemas/data";

// The data the company relies on (ADR-024): what it is, where it lives, which Bot keeps it and how
// old it may get. Whoever may give the keeper work sets it; each change is an audit entry.

function missing(error: unknown, notFound: () => Error): never {
  if (error instanceof DatasetNotFound) throw notFound();
  throw error;
}

export const dataRouter = {
  /** The data of the Bots the caller works with, each with its age. */
  list: protectedProcedure
    .output(datasetsSchema)
    .handler(({ context }) => datasetDesk(context).list(context.access)),

  /** Puts a dataset on the list, or changes the one `id` names. */
  save: protectedProcedure
    .input(saveDatasetInputSchema)
    .output(datasetRefSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => ({
      id: await datasetDesk(context)
        .save(
          context.actor,
          { access: context.access, asker: standingOf(context), viewer: viewerOf(context) },
          input,
        )
        .catch((error: unknown) => missing(error, () => errors.NOT_FOUND())),
    })),

  /** Takes a dataset off the list; the file or the app's records stay. */
  remove: protectedProcedure
    .input(datasetRefSchema)
    .output(datasetsSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      const desk = datasetDesk(context);
      await desk
        .remove(context.actor, context.access, input.id)
        .catch((error: unknown) => missing(error, () => errors.NOT_FOUND()));
      return desk.list(context.access);
    }),

  /** Says that a dataset was compared with its source and is right as it stands. */
  checked: protectedProcedure
    .input(datasetRefSchema)
    .output(datasetsSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      const desk = datasetDesk(context);
      await desk
        .checked(context.access, input.id)
        .catch((error: unknown) => missing(error, () => errors.NOT_FOUND()));
      return desk.list(context.access);
    }),
};
