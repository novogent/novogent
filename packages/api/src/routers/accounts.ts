import { onOwnDevice } from "../access/own-device";
import { protectedProcedure, superadminProcedure } from "../index";
import { accountActions } from "../company/account-actions";
import type { CompanySource } from "../company/installations";
import { runModelCommand } from "../company/model-dispatch";
import { teamModels } from "../company/team-models";
import { repairDesk } from "../waiting/start";

/** An owner put an account right: what waited for it is checked and goes on. */
function accountRepaired(context: CompanySource): void {
  void repairDesk(context)
    .accountsChanged()
    .catch(() => undefined);
}

export const accountsRouter = {
  /** The services Bots think with and the main Bot's model; members read it, too. */
  overview: protectedProcedure
    .input(accountActions.overview.input)
    .output(accountActions.overview.output)
    .handler(async ({ context, input, signal }) => {
      const state = await runModelCommand(context, accountActions.overview, input, signal);
      return { ...state, canChange: context.person?.superadmin === true };
    }),

  /** The ways to connect another service. */
  ways: superadminProcedure
    .input(accountActions.ways.input)
    .output(accountActions.ways.output)
    .handler(async ({ context, input, signal }) => {
      return runModelCommand(context, accountActions.ways, input, signal);
    }),

  /**
   * Makes a connected model the main Bot's model, which new Bots start with. On the primary computer
   * it is the workspace's, so the Bots that follow the workspace take it too.
   */
  setDefault: superadminProcedure
    .input(accountActions.setDefault.input)
    .output(accountActions.setDefault.output)
    .errors({ SERVICE_UNKNOWN: { status: 404 } })
    .handler(async ({ context, input, signal, errors }) => {
      const change = () =>
        runModelCommand(context, accountActions.setDefault, input, signal, errors);
      return input.home === "primary" ? teamModels(context).changeWorkspace(change) : change();
    }),

  /** The Bots whose own model is billed per call: who stops once only plans may be used. */
  billed: superadminProcedure
    .input(accountActions.billed.input)
    .output(accountActions.billed.output)
    .handler(async ({ context, input, signal }) => {
      return runModelCommand(context, accountActions.billed, input, signal);
    }),

  /** The model each helper job (chat titles, chat summaries, reading pictures) runs on. */
  helpers: protectedProcedure
    .input(accountActions.helpers.input)
    .output(accountActions.helpers.output)
    .handler(async ({ context, input, signal }) => {
      return runModelCommand(context, accountActions.helpers, input, signal);
    }),

  /** Puts a helper job of every Bot on a connected service's model, or back to automatic with null. */
  setHelper: superadminProcedure
    .input(accountActions.setHelper.input)
    .output(accountActions.setHelper.output)
    .errors({ SERVICE_UNKNOWN: { status: 404 } })
    .handler(async ({ context, input, signal, errors }) => {
      return runModelCommand(context, accountActions.setHelper, input, signal, errors);
    }),

  /** One service with its keys and accounts and how they take turns; members read it, too. */
  service: protectedProcedure
    .input(accountActions.service.input)
    .output(accountActions.service.output)
    .errors({ SERVICE_UNKNOWN: { status: 404 } })
    .handler(async ({ context, input, signal, errors }) => {
      return runModelCommand(context, accountActions.service, input, signal, errors);
    }),

  /** What every Bot on a Claude plan does once the plan is used up. */
  setPlanOverage: superadminProcedure
    .input(accountActions.setPlanOverage.input)
    .output(accountActions.setPlanOverage.output)
    .errors({ SERVICE_UNKNOWN: { status: 404 } })
    .handler(async ({ context, input, signal, errors }) => {
      return runModelCommand(context, accountActions.setPlanOverage, input, signal, errors);
    }),

  /**
   * Adds the person's key to a service: the first one where Hermes keeps a service's key, a later
   * one beside it, so Hermes moves to it when another reaches a limit. Hermes tries it first.
   */
  addKey: superadminProcedure
    .input(accountActions.addKey.input)
    .output(accountActions.addKey.output)
    .errors({ KEY_UNKNOWN: { status: 404 }, KEY_REJECTED: { status: 422 } })
    .handler(async ({ context, input, signal, errors }) => {
      const added = await runModelCommand(context, accountActions.addKey, input, signal, errors);
      accountRepaired(context);
      return added;
    }),

  /** Removes one key or account of a service; the last one disconnects the service. */
  removeCredential: superadminProcedure
    .input(accountActions.removeCredential.input)
    .output(accountActions.removeCredential.output)
    .errors({ CREDENTIAL_UNKNOWN: { status: 404 } })
    .handler(async ({ context, input, signal, errors }) => {
      return runModelCommand(context, accountActions.removeCredential, input, signal, errors);
    }),

  /** How a service's keys and accounts take turns, for every Bot. */
  setKeyOrder: superadminProcedure
    .input(accountActions.setKeyOrder.input)
    .output(accountActions.setKeyOrder.output)
    .handler(async ({ context, input, signal }) => {
      return runModelCommand(context, accountActions.setKeyOrder, input, signal);
    }),

  /**
   * Sets the backup models every Bot tries in order when its own model cannot answer. A model
   * must be one a connected service offers, or one already in the list, which keeps its settings.
   */
  setBackups: superadminProcedure
    .input(accountActions.setBackups.input)
    .output(accountActions.setBackups.output)
    .errors({ SERVICE_UNKNOWN: { status: 404 } })
    .handler(async ({ context, input, signal, errors }) => {
      const set = await runModelCommand(context, accountActions.setBackups, input, signal, errors);
      accountRepaired(context);
      return set;
    }),

  /** Disconnects a service; when the main Bot was using it, another connected one takes over. */
  disconnect: superadminProcedure
    .input(accountActions.disconnect.input)
    .output(accountActions.disconnect.output)
    .errors({ SERVICE_UNKNOWN: { status: 404 } })
    .handler(async ({ context, input, signal, errors }) => {
      return runModelCommand(context, accountActions.disconnect, input, signal, errors);
    }),

  /** Starts a sign-in: the code to type on the provider's page and where that page is. */
  signInStart: superadminProcedure
    .input(accountActions.signInStart.input)
    .output(accountActions.signInStart.output)
    .errors({ SIGN_IN_DISABLED: { status: 409 }, SIGN_IN_UNAVAILABLE: { status: 502 } })
    .handler(async ({ context, input, signal, errors }) => {
      return runModelCommand(context, accountActions.signInStart, input, signal, errors);
    }),

  /**
   * Where a sign-in stands, answering as soon as it changes (or after about 20 s). Once it is
   * approved, the main Bot is given a model from it when it had none that works.
   */
  signInPoll: superadminProcedure
    .input(accountActions.signInPoll.input)
    .output(accountActions.signInPoll.output)
    .handler(async ({ context, input, signal }) => {
      const poll = await runModelCommand(context, accountActions.signInPoll, input, signal);
      if (poll.state === "approved") accountRepaired(context);
      return poll;
    }),

  /**
   * Finishes a sign-in on the provider's page whose way back could not reach this server: the
   * address the page sent the person to, or the code it showed.
   */
  signInSubmit: superadminProcedure
    .input(accountActions.signInSubmit.input)
    .output(accountActions.signInSubmit.output)
    .errors({ SIGN_IN_CODE_REJECTED: { status: 422 } })
    .handler(async ({ context, input, signal, errors }) => {
      return runModelCommand(context, accountActions.signInSubmit, input, signal, errors);
    }),

  signInCancel: superadminProcedure
    .input(accountActions.signInCancel.input)
    .output(accountActions.signInCancel.output)
    .handler(async ({ context, input, signal }) => {
      return runModelCommand(context, accountActions.signInCancel, input, signal);
    }),

  /** What answers at an address the person typed, seen from Hermes's side of the network. */
  probeServer: superadminProcedure
    .input(accountActions.probeServer.input)
    .output(accountActions.probeServer.output)
    .errors({
      SERVER_ADDRESS: { status: 422 },
      SERVER_UNREACHABLE: { status: 422 },
      SERVER_NEEDS_KEY: { status: 422 },
      SERVER_KEY_REJECTED: { status: 422 },
      SERVER_NOT_MODELS: { status: 422 },
      SERVER_NO_MODELS: { status: 422 },
    })
    .handler(async ({ context, input, signal, errors }) => {
      return runModelCommand(context, accountActions.probeServer, input, signal, errors);
    }),

  /**
   * Saves a model server in Hermes; its models become a service every Bot can think with. Whoever
   * runs that server reads what the Bots send it, so an owner names it on their own device.
   */
  saveServer: superadminProcedure
    .use(
      onOwnDevice("/settings/models", {
        also: "For a server that needs a key, request_secret opens a card that shows them its address and takes the key.",
      }),
    )
    .input(accountActions.saveServer.input)
    .output(accountActions.saveServer.output)
    .errors({ SERVER_UNREACHABLE: { status: 422 }, SERVER_NO_MODELS: { status: 422 } })
    .handler(async ({ context, input, signal, errors }) => {
      return runModelCommand(context, accountActions.saveServer, input, signal, errors);
    }),

  /** Lets every Bot make pictures with the drawing service that is set up, or stops it. */
  setPictures: superadminProcedure
    .input(accountActions.setPictures.input)
    .output(accountActions.setPictures.output)
    .errors({ PICTURES_UNAVAILABLE: { status: 409 } })
    .handler(async ({ context, input, signal, errors }) => {
      return runModelCommand(context, accountActions.setPictures, input, signal, errors);
    }),
};
