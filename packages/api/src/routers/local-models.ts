import { protectedProcedure, superadminProcedure } from "../index";
import { engineActions } from "../company/engine-actions";
import { runModelCommand } from "../company/model-dispatch";

const refused = {
  MODEL_UNKNOWN: { status: 404 },
  MODEL_TOO_BIG: { status: 409 },
  /** A package manager manages this Hermes, so its settings cannot be changed from here. */
  HERMES_MANAGED: { status: 409 },
} as const;

export const localModelsRouter = {
  /** This computer, the engine, the catalog priced for this machine, and the jobs under way. */
  overview: protectedProcedure
    .input(engineActions.localOverview.input)
    .output(engineActions.localOverview.output)
    .handler(async ({ context, input, signal }) => {
      const state = await runModelCommand(context, engineActions.localOverview, input, signal);
      return { ...state, canChange: context.person?.superadmin === true };
    }),

  /** Installs, or updates, the engine that runs models on this computer. */
  installEngine: superadminProcedure
    .input(engineActions.localInstallEngine.input)
    .output(engineActions.localInstallEngine.output)
    .handler(async ({ context, input, signal }) => {
      return runModelCommand(context, engineActions.localInstallEngine, input, signal);
    }),

  /** Downloads this machine's build of a catalog model; null when it is on disk already. */
  download: superadminProcedure
    .input(engineActions.localDownload.input)
    .output(engineActions.localDownload.output)
    .errors(refused)
    .handler(async ({ context, input, signal, errors }) => {
      return runModelCommand(context, engineActions.localDownload, input, signal, errors);
    }),

  pause: superadminProcedure
    .input(engineActions.localPause.input)
    .output(engineActions.localPause.output)
    .errors({ MODEL_UNKNOWN: refused.MODEL_UNKNOWN })
    .handler(async ({ context, input, signal, errors }) => {
      return runModelCommand(context, engineActions.localPause, input, signal, errors);
    }),

  resume: superadminProcedure
    .input(engineActions.localResume.input)
    .output(engineActions.localResume.output)
    .errors({ MODEL_UNKNOWN: refused.MODEL_UNKNOWN })
    .handler(async ({ context, input, signal, errors }) => {
      return runModelCommand(context, engineActions.localResume, input, signal, errors);
    }),

  /** Stops a download; what it fetched is kept, so downloading the model again continues it. */
  cancel: superadminProcedure
    .input(engineActions.localCancel.input)
    .output(engineActions.localCancel.output)
    .errors({ MODEL_UNKNOWN: refused.MODEL_UNKNOWN })
    .handler(async ({ context, input, signal, errors }) => {
      return runModelCommand(context, engineActions.localCancel, input, signal, errors);
    }),

  /** Makes a downloaded model the main Bot's model. */
  use: superadminProcedure
    .input(engineActions.localUse.input)
    .output(engineActions.localUse.output)
    .errors(refused)
    .handler(async ({ context, input, signal, errors }) => {
      return runModelCommand(context, engineActions.localUse, input, signal, errors);
    }),
};
