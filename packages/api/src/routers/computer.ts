import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { ownDevice } from "../access/own-device";
import { mayWatch } from "../access/reach";
import { runComputerAction } from "../company/ability-dispatch";
import { screenOwner, type ComputerAction, type ComputerResult } from "../company/computer-actions";
import { BindingError } from "../company/bindings";
import { decisionDesk, waitingTakeover } from "../company/decisions";
import { requireOwnPlace } from "../company/work-place";
import type { Context, Person } from "../context";
import {
  personProcedure,
  protectedProcedure,
  signedInProcedure,
  superadminProcedure,
} from "../index";
import { botIdSchema } from "../schemas/bots";
import {
  commandPlaceNameSchema,
  commandPlacesSchema,
  computerSettingsSchema,
  computerSignInsSchema,
  computerSignOutSchema,
  computerStatusSchema,
  computerStillSchema,
  setupPasswordSchema,
  siteNameSchema,
  viewerKeySchema,
  type ComputerStatus,
} from "../schemas/computer";

// A Bot's computer is per Bot and its screen is the company's own work surface, so every signed-in
// person may watch it, start or stop it and take it over, like the Bot's chat. Setting it up
// installs programs for the whole server, so only the superadmin may. The live picture itself
// goes through the server's screen relay (apps/server/src/screen-relay.ts), not through here.

const botInput = z.object({ botId: botIdSchema });
const viewerInput = botInput.extend({ viewer: viewerKeySchema });

const computerErrors = {
  COMPUTER_UNAVAILABLE: { status: 404 },
  COMPUTER_OFF: { status: 409 },
  COMPUTER_IN_USE: { status: 409 },
  SETUP_BUSY: { status: 409 },
} as const;
type ComputerErrors = { [K in keyof typeof computerErrors]: () => Error };

type Caller = Context & { person: Person | null };
type Change = Extract<ComputerAction, { op: "screen" }>["change"];

function principal(context: Caller, botId: string) {
  if (!context.person) return null;
  const session = context.session?.session.id;
  if (session) return screenOwner(botId, context.person.id, { session });
  return context.bot ? screenOwner(botId, context.person.id, { bot: context.bot.profile }) : null;
}

function requiredOwner(context: Caller, botId: string) {
  const owner = principal(context, botId);
  if (!owner) throw new ORPCError("FORBIDDEN");
  return owner;
}

function refused(reply: ComputerResult, errors: ComputerErrors) {
  if (reply.op !== "refused") return;
  switch (reply.reason) {
    case "unavailable":
      throw errors.COMPUTER_UNAVAILABLE();
    case "not_running":
      throw errors.COMPUTER_OFF();
    case "not_yours":
      throw errors.COMPUTER_IN_USE();
    case "busy":
      throw errors.SETUP_BUSY();
    default:
      throw new BindingError("mismatch");
  }
}

async function screen(
  context: Caller,
  botId: string,
  change: Change,
  signal: AbortSignal | undefined,
  errors?: ComputerErrors,
): Promise<ComputerStatus> {
  const result = await runComputerAction(context, botId, { op: "screen", change }, signal);
  if (errors) refused(result, errors);
  if (result.op !== "screen") throw new BindingError("mismatch");
  const status = result.status;
  if (status.availability === "unavailable") return status;
  return {
    ...status,
    ask: await waitingTakeover(context.db, botId, context.person?.id ?? null),
    canSetUp: context.person?.superadmin === true,
  };
}

async function settings(
  context: Caller,
  botId: string,
  signal: AbortSignal | undefined,
  on?: boolean,
) {
  const result = await runComputerAction(context, botId, { op: "settings", on }, signal);
  if (result.op !== "settings") throw new BindingError("mismatch");
  return result.settings;
}

/** A Bot names a site as it likes: an address, or a name in capitals. */
function siteOf(text: string): string | null {
  try {
    const { hostname } = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    return siteNameSchema.safeParse(hostname).data ?? null;
  } catch {
    return null;
  }
}

/** Lists the sites a person was asked to sign the Bot in to. The computer is back whatever comes of it. */
async function noteSignIns(context: Caller, botId: string, sites: string[]): Promise<void> {
  for (const site of new Set(sites.map(siteOf)))
    if (site)
      await runComputerAction(context, botId, { op: "signedIn", site }).catch(() => undefined);
}

export const computerRouter = {
  /** The Bot's computer now: whether it exists here, is set up and on, and who has it. */
  status: protectedProcedure
    .input(botInput.extend({ viewer: viewerKeySchema.optional() }))
    .output(computerStatusSchema)
    .handler(async ({ context, input, signal }) => {
      if (!(await mayWatch(context.db, context.access, input.botId)))
        return { availability: "unavailable" as const };
      return screen(
        context,
        input.botId,
        { kind: "status", owner: principal(context, input.botId), viewer: input.viewer },
        signal,
      );
    }),

  /** A still of the screen for the preview; none while a person has it. */
  still: protectedProcedure
    .input(botInput)
    .output(computerStillSchema)
    .errors(computerErrors)
    .handler(async ({ context, input, signal, errors }) => {
      const result = await runComputerAction(context, input.botId, { op: "still" }, signal);
      refused(result, errors);
      if (result.op !== "still") throw new BindingError("mismatch");
      return result.still;
    }),

  /** Starts the computer; it answers once the desktop is up. */
  start: protectedProcedure
    .input(botInput.extend({ viewer: viewerKeySchema.optional() }))
    .output(computerStatusSchema)
    .errors(computerErrors)
    .handler(({ context, input, signal, errors }) =>
      screen(
        context,
        input.botId,
        { kind: "start", owner: principal(context, input.botId), viewer: input.viewer },
        signal,
        errors,
      ),
    ),

  /** Stops the computer. While a person has it, only with `force`. */
  stop: protectedProcedure
    .input(botInput.extend({ force: z.boolean().default(false) }))
    .output(computerStatusSchema)
    .errors(computerErrors)
    .handler(({ context, input, signal, errors }) =>
      screen(
        context,
        input.botId,
        { kind: "stop", owner: principal(context, input.botId), force: input.force },
        signal,
        errors,
      ),
    ),

  /**
   * Takes the computer over from this page: the Bot's screen tools wait and only this page's keys
   * and pointer reach the screen until it is given back. The most recent take over wins. While the
   * Bot asks for a person, taking over answers its request, and its step becomes the hold's reason.
   */
  takeOver: signedInProcedure
    .input(viewerInput)
    .output(computerStatusSchema)
    .errors(computerErrors)
    .handler(async ({ context, input, signal, errors }) => {
      const { botId, viewer } = input;
      const { id: viewerId } = context.session.user;
      const ask = await waitingTakeover(context.db, botId, viewerId);
      const status = await screen(
        context,
        botId,
        { kind: "take", owner: requiredOwner(context, botId), viewer, reason: ask?.step ?? "" },
        signal,
        errors,
      );
      if (!ask || status.availability !== "available") return status;
      await decisionDesk(context).takeoverTaken(ask.id, viewerId);
      return { ...status, ask: await waitingTakeover(context.db, botId, viewerId) };
    }),

  /**
   * Gives the computer back to the Bot. The person's own hold, from any page in the same sign-in, is always
   * theirs to give back; someone else's only with `force`, for a hold nobody is there to end. A
   * request the Bot made for a person is then done, and the Bot is told in its chat to carry on.
   */
  giveBack: signedInProcedure
    .input(viewerInput.extend({ force: z.boolean().default(false) }))
    .output(computerStatusSchema)
    .errors(computerErrors)
    .handler(async ({ context, input, signal, errors }) => {
      const { botId, viewer, force } = input;
      const status = await screen(
        context,
        botId,
        { kind: "give", owner: requiredOwner(context, botId), viewer, force },
        signal,
        errors,
      );
      if (status.availability !== "available") return status;
      const { id: viewerId } = context.session.user;
      const sites = await decisionDesk(context).handBack({ kind: "person", id: viewerId }, botId);
      await noteSignIns(context, botId, sites);
      return { ...status, ask: await waitingTakeover(context.db, botId, viewerId) };
    }),

  /** Whether the Bot's browser opens on its computer. */
  settings: protectedProcedure
    .input(botInput)
    .output(computerSettingsSchema)
    .handler(({ context, input, signal }) => settings(context, input.botId, signal)),

  /**
   * Opens the Bot's browser on its computer from now on, with the computer starting by itself
   * when the Bot browses, or turns that off.
   */
  setBrowserOnScreen: superadminProcedure
    .input(botInput.extend({ on: z.boolean() }))
    .output(computerSettingsSchema)
    .handler(({ context, input, signal }) => settings(context, input.botId, signal, input.on)),

  /** The websites the Bot's browser is signed in to. */
  signIns: protectedProcedure
    .input(botInput)
    .output(computerSignInsSchema)
    .handler(async ({ context, input, signal }) => {
      const result = await runComputerAction(context, input.botId, { op: "signIns" }, signal);
      if (result.op !== "signIns") throw new BindingError("mismatch");
      return result.signIns;
    }),

  /**
   * Signs the Bot's browser out of one website and every address that shares its sign-in; while the
   * browser is off, when it starts next. The account itself and its other devices stay as they are.
   * Nothing brings a sign-in back, so work that no person started never ends one.
   */
  signOut: personProcedure
    .input(botInput.extend({ site: siteNameSchema }))
    .output(computerSignOutSchema)
    .handler(async ({ context, input, signal }) => {
      const action = { op: "signOut", site: input.site } as const;
      const result = await runComputerAction(context, input.botId, action, signal);
      if (result.op !== "signOut") throw new BindingError("mismatch");
      return result.end;
    }),

  /** Where the Bot runs its commands and the other places Hermes offers, each with what it needs. */
  commandPlaces: protectedProcedure
    .input(botInput)
    .output(commandPlacesSchema)
    .handler(async ({ context, input, signal }) => {
      const result = await runComputerAction(context, input.botId, { op: "places" }, signal);
      if (result.op !== "places") throw new BindingError("mismatch");
      return result.places;
    }),

  /**
   * Runs the Bot's commands in another ready place from its next command on, in this Bot's own
   * settings only. A chat busy with a turn moves once that turn ends. A computer that runs in the
   * place the commands leave is turned off first. A Bot moves them only from this machine into a
   * container; any other move is an owner's, on their own device. While the workspace keeps Bots on
   * their own computer nobody moves them to another one.
   */
  setCommandPlace: superadminProcedure
    .input(botInput.extend({ place: commandPlaceNameSchema }))
    .output(commandPlacesSchema)
    .errors({
      PLACE_NOT_READY: { status: 409 },
      COMPUTER_STARTING: { status: 409 },
      PLACE_REFUSED: { status: 422, data: z.object({ reason: z.string() }) },
    })
    .handler(async ({ context, input, signal, errors }) => {
      await requireOwnPlace(context.db, input.place);
      const result = await runComputerAction(
        context,
        input.botId,
        { op: "move", place: input.place, actor: context.actor.kind },
        signal,
      );
      if (result.op === "refused") {
        if (result.reason === "own_device")
          throw ownDevice(
            `/bots/${input.botId}/computer`,
            "You move a Bot's commands only from this machine into a container.",
          );
        if (result.reason === "not_ready") throw errors.PLACE_NOT_READY();
        if (result.reason === "starting") throw errors.COMPUTER_STARTING();
        if (result.reason === "unknown")
          throw errors.PLACE_REFUSED({
            data: { reason: `Unknown terminal backend: '${input.place}'` },
          });
      }
      if (result.op !== "move") throw new BindingError("mismatch");
      return result.places;
    }),

  /**
   * Sets the computer up on the server with Hermes's installer (about 200 MB of desktop programs
   * for the whole machine). The run is followed through `status`.
   */
  setUp: superadminProcedure
    .input(botInput)
    .output(computerStatusSchema)
    .errors(computerErrors)
    .handler(({ context, input, signal, errors }) =>
      screen(
        context,
        input.botId,
        { kind: "setup", owner: requiredOwner(context, input.botId) },
        signal,
        errors,
      ),
    ),

  /**
   * Answers the setup's question for the server's sudo password; null declines it. The password
   * goes straight to Hermes in the answer and is kept nowhere.
   */
  answerSetup: superadminProcedure
    .input(botInput.extend({ password: setupPasswordSchema.nullable() }))
    .output(z.object({ answered: z.boolean() }))
    .handler(async ({ context, input, signal }) => {
      const result = await runComputerAction(
        context,
        input.botId,
        { op: "answer", owner: requiredOwner(context, input.botId), password: input.password },
        signal,
      );
      if (result.op !== "answer") throw new BindingError("mismatch");
      return { answered: result.answered };
    }),
};
