import { companyBot, profileName } from "../company/identity";
import type { Database } from "@novogent/db";
import { display, terminalBackends, type BotConnection, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { decisionDesk, waitingTakeover, type TakeoverAsk } from "../company/decisions";
import { protectedProcedure, signedInProcedure, superadminProcedure } from "../index";
import { botIdSchema } from "../schemas/bots";
import {
  commandPlaceNameSchema,
  commandPlacesSchema,
  computerSettingsSchema,
  computerStatusSchema,
  computerStillSchema,
  setupPasswordSchema,
  viewerKeySchema,
  type ComputerControl,
  type ComputerSetup,
  type CommandPlaces,
  type ComputerStatus,
} from "../schemas/computer";
import { fromHermes } from "./memory";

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

/** A screen refusal as the error a client acts on; anything else goes on to `fromHermes`. */
function refusal(error: unknown, errors: ComputerErrors): never {
  if (error instanceof display.ScreenError) {
    switch (error.reason) {
      case "unavailable":
        throw errors.COMPUTER_UNAVAILABLE();
      case "not_running":
        throw errors.COMPUTER_OFF();
      case "not_yours":
        throw errors.COMPUTER_IN_USE();
      case "busy":
        throw errors.SETUP_BUSY();
      case "failed":
        throw new ORPCError("BAD_GATEWAY", { cause: error });
    }
  }
  throw error;
}

/** Hermes's places for a Bot's commands, with the one it uses marked `active`. */
function placesOf(
  backends: terminalBackends.TerminalBackend[],
  active: string = backends.find((backend) => backend.active)?.name ?? "local",
): CommandPlaces {
  return {
    places: backends.map((backend) => ({
      name: backend.name,
      label: backend.label,
      description: backend.description,
      active: backend.name === active,
      status: backend.status === "needs_setup" ? "needs-setup" : backend.status,
      detail: backend.detail,
    })),
  };
}

/**
 * One setup runs per Hermes host. Only its initiating Bot and person can answer
 * the installer's password prompt.
 */
interface SetupRun {
  bot: BotConnection;
  userId: string;
  setup: ComputerSetup;
  answer: ((value: string | null) => void) | null;
  endedAt: number | null;
}
const setups = new WeakMap<HermesHub, SetupRun>();
const SETUP_SHOWN_MS = 10 * 60_000;
const LINE_MAX = 300;

function currentSetup(
  hub: HermesHub,
  bot: BotConnection,
  userId: string | null,
): ComputerSetup | null {
  const run = setups.get(hub);
  if (!run) return null;
  if (run.endedAt && Date.now() - run.endedAt > SETUP_SHOWN_MS) {
    setups.delete(hub);
    return null;
  }
  return run.bot === bot && run.userId === userId ? run.setup : null;
}

function controlOf(
  bot: BotConnection,
  lease: display.ScreenLease,
  userId: string | null,
  viewerKey: string | undefined,
): ComputerControl {
  if (lease.holder === "bot") return "bot";
  const holder = display.screenViewers.holderOf(bot, lease);
  if (!holder || holder.owner !== userId) return "someone";
  return holder.key === viewerKey ? "you" : "you-elsewhere";
}

function toComputer(
  hub: HermesHub,
  bot: BotConnection,
  status: display.ScreenStatus,
  caller: { userId: string | null; superadmin: boolean; viewer?: string },
  ask: TakeoverAsk | null,
): ComputerStatus {
  return {
    availability: "available",
    supported: status.supported,
    installed: status.installed,
    running: status.running,
    control: controlOf(bot, status.lease, caller.userId, caller.viewer),
    since: status.lease.since > 0 ? Math.round(status.lease.since * 1000) : null,
    reason: status.lease.reason,
    ask,
    blocker: status.blocker,
    size: status.size,
    missing: status.missing,
    placement: status.placement,
    memoryAvailableMb: status.memoryAvailableMb,
    canSetUp: caller.superadmin,
    setup: currentSetup(hub, bot, caller.userId),
  };
}

/** `person` is null for a Bot's call that no person asked for; it holds no screen. */
interface Caller {
  person: { id: string; superadmin?: boolean | null } | null;
}
const callerOf = (context: Caller, viewer?: string) => ({
  userId: context.person?.id ?? null,
  superadmin: context.person?.superadmin === true,
  ...(viewer ? { viewer } : {}),
});

async function readComputer(
  hub: HermesHub,
  db: Database,
  botId: string,
  caller: ReturnType<typeof callerOf>,
): Promise<ComputerStatus> {
  const bot = companyBot(hub, botId);
  try {
    const [status, ask] = await Promise.all([
      display.screenStatus(bot),
      waitingTakeover(db, botId),
    ]);
    return toComputer(hub, bot, status, caller, ask);
  } catch (error) {
    if (error instanceof display.ScreenError && error.reason === "unavailable") {
      return { availability: "unavailable" };
    }
    throw error;
  }
}

/** The page's viewer on this Bot's connection; another account's key is refused. */
function viewerOf(bot: BotConnection, key: string, userId: string): display.ScreenViewer {
  const viewer = display.screenViewers.claim(bot, key, userId);
  if (!viewer) throw new ORPCError("FORBIDDEN");
  return viewer;
}

function setupEnded(run: SetupRun, end: display.InstallEnd) {
  run.answer = null;
  run.endedAt = Date.now();
  const command = end.status?.installCommand ?? run.setup.command;
  if (end.code === 0 && end.status?.installed !== false) {
    run.setup = { ...run.setup, phase: "done", line: null };
  } else {
    // -2: an unprivileged host without sudo; Hermes streamed the command for root.
    const needsRoot = end.code === -2;
    run.setup = {
      ...run.setup,
      phase: "failed",
      command: needsRoot && command ? command.replace(/^sudo\s+/, "") : command,
      needsRoot,
    };
  }
}

export const computerRouter = {
  /** The Bot's computer now: whether it exists here, is set up and on, and who has it. */
  status: protectedProcedure
    .input(botInput.extend({ viewer: viewerKeySchema.optional() }))
    .output(computerStatusSchema)
    .handler(({ context, input }) =>
      fromHermes(
        context,
        (hub) => readComputer(hub, context.db, input.botId, callerOf(context, input.viewer)),
        input.botId,
      ),
    ),

  /** A still of the screen for the preview; none while a person has it. */
  still: protectedProcedure
    .input(botInput)
    .output(computerStillSchema)
    .errors(computerErrors)
    .handler(({ context, input, errors }) =>
      fromHermes(
        context,
        (hub) =>
          display
            .screenStill(companyBot(hub, input.botId))
            .catch((error) => refusal(error, errors)),
        input.botId,
      ),
    ),

  /** Starts the computer; it answers once the desktop is up. */
  start: protectedProcedure
    .input(botInput.extend({ viewer: viewerKeySchema.optional() }))
    .output(computerStatusSchema)
    .errors(computerErrors)
    .handler(({ context, input, errors }) =>
      fromHermes(
        context,
        async (hub) => {
          const bot = companyBot(hub, input.botId);
          const status = await display.startScreen(bot).catch((error) => refusal(error, errors));
          return toComputer(
            hub,
            bot,
            status,
            callerOf(context, input.viewer),
            await waitingTakeover(context.db, input.botId),
          );
        },
        input.botId,
      ),
    ),

  /** Stops the computer. While a person has it, only with `force`. */
  stop: protectedProcedure
    .input(botInput.extend({ force: z.boolean().default(false) }))
    .output(computerStatusSchema)
    .errors(computerErrors)
    .handler(({ context, input, errors }) =>
      fromHermes(
        context,
        async (hub) => {
          const bot = companyBot(hub, input.botId);
          const status = await display
            .stopScreen(bot, input.force)
            .catch((error) => refusal(error, errors));
          return toComputer(
            hub,
            bot,
            status,
            callerOf(context),
            await waitingTakeover(context.db, input.botId),
          );
        },
        input.botId,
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
    .handler(({ context, input, errors }) =>
      fromHermes(
        context,
        async (hub) => {
          const bot = companyBot(hub, input.botId);
          const userId = context.session.user.id;
          const viewer = viewerOf(bot, input.viewer, userId);
          const ask = await waitingTakeover(context.db, input.botId);
          const reason = ask?.step ?? "";
          try {
            const viewerId = viewer.viewerId ?? (await display.observeViewer(bot, viewer));
            await display.takeScreen(bot, viewerId, reason).catch(async (error: unknown) => {
              // Minted on a connection that has since been replaced: a fresh id, once.
              if (!(error instanceof display.ScreenError) || error.reason !== "not_yours")
                throw error;
              await display.takeScreen(bot, await display.observeViewer(bot, viewer), reason);
            });
          } catch (error) {
            refusal(error, errors);
          }
          if (ask) await decisionDesk(context.db, context.hermes).takeoverTaken(ask.id, userId);
          return readComputer(hub, context.db, input.botId, callerOf(context, input.viewer));
        },
        input.botId,
      ),
    ),

  /**
   * Gives the computer back to the Bot. The person's own hold, from any of their pages, is always
   * theirs to give back; someone else's only with `force`, for a hold nobody is there to end. A
   * request the Bot made for a person is then done, and the Bot is told in its chat to carry on.
   */
  giveBack: signedInProcedure
    .input(viewerInput.extend({ force: z.boolean().default(false) }))
    .output(computerStatusSchema)
    .errors(computerErrors)
    .handler(({ context, input, errors }) =>
      fromHermes(
        context,
        async (hub) => {
          const bot = companyBot(hub, input.botId);
          const userId = context.session.user.id;
          viewerOf(bot, input.viewer, userId);
          try {
            const { lease } = await display.screenStatus(bot);
            const holder = display.screenViewers.holderOf(bot, lease);
            const own =
              holder?.owner === userId
                ? display.screenViewers.claim(bot, holder.key, userId)
                : null;
            if (lease.holder === "person") {
              if (own?.viewerId) {
                await display
                  .returnScreen(bot, { viewerId: own.viewerId })
                  .catch(() => display.returnScreen(bot, { force: true }));
              } else if (input.force) {
                await display.returnScreen(bot, { force: true });
              } else {
                throw errors.COMPUTER_IN_USE();
              }
            }
          } catch (error) {
            refusal(error, errors);
          }
          await decisionDesk(context.db, context.hermes).handBack(
            { kind: "person", id: userId },
            input.botId,
          );
          return readComputer(hub, context.db, input.botId, callerOf(context, input.viewer));
        },
        input.botId,
      ),
    ),

  /** Whether the Bot's browser opens on its computer. */
  settings: protectedProcedure
    .input(botInput)
    .output(computerSettingsSchema)
    .handler(({ context, input }) =>
      fromHermes(
        context,
        async (hub) => ({
          browserOnScreen: (await display.screenSettings(hub.api, profileName(hub, input.botId)))
            .browserOnScreen,
        }),
        input.botId,
      ),
    ),

  /**
   * Opens the Bot's browser on its computer from now on, with the computer starting by itself
   * when the Bot browses, or turns that off.
   */
  setBrowserOnScreen: protectedProcedure
    .input(botInput.extend({ on: z.boolean() }))
    .output(computerSettingsSchema)
    .handler(({ context, input }) =>
      fromHermes(
        context,
        async (hub) => {
          await display.setBrowserOnScreen(hub.api, profileName(hub, input.botId), input.on);
          return { browserOnScreen: input.on };
        },
        input.botId,
      ),
    ),

  /** Where the Bot runs its commands and the other places Hermes offers, each with what it needs. */
  commandPlaces: protectedProcedure
    .input(botInput)
    .output(commandPlacesSchema)
    .handler(({ context, input }) =>
      fromHermes(
        context,
        async (hub) =>
          placesOf(
            (await terminalBackends.listBackends(hub.api, profileName(hub, input.botId))).backends,
          ),
        input.botId,
      ),
    ),

  /**
   * Runs the Bot's commands in another ready place from its next command on, in this Bot's own
   * settings only. A chat busy with a turn moves once that turn ends. A computer that runs in the
   * place the commands leave is turned off first.
   */
  setCommandPlace: superadminProcedure
    .input(botInput.extend({ place: commandPlaceNameSchema }))
    .output(commandPlacesSchema)
    .errors({
      PLACE_NOT_READY: { status: 409 },
      COMPUTER_STARTING: { status: 409 },
      PLACE_REFUSED: { status: 422, data: z.object({ reason: z.string() }) },
    })
    .handler(({ context, input, errors }) =>
      fromHermes(
        context,
        async (hub) => {
          const { backends } = await terminalBackends.listBackends(
            hub.api,
            profileName(hub, input.botId),
          );
          const target = backends.find((backend) => backend.name === input.place);
          if (target && !target.active) {
            if (target.status !== "ready") throw errors.PLACE_NOT_READY();
            const bot = companyBot(hub, input.botId);
            if (display.screenStarting(bot)) throw errors.COMPUTER_STARTING();
            await display.stopScreenForMove(bot);
          }
          let written: string;
          try {
            written = await terminalBackends.selectBackend(
              hub.api,
              profileName(hub, input.botId),
              input.place,
            );
          } catch (error) {
            if (error instanceof terminalBackends.BackendRefused)
              throw errors.PLACE_REFUSED({ data: { reason: error.reason } });
            throw error;
          }
          // The choice is saved either way; a chat not reattached now takes it up on its next attach.
          await companyBot(hub, input.botId)
            .reattach()
            .catch(() => undefined);
          return placesOf(backends, written);
        },
        input.botId,
      ),
    ),

  /**
   * Sets the computer up on the server with Hermes's installer (about 200 MB of desktop programs
   * for the whole machine). The run is followed through `status`.
   */
  setUp: superadminProcedure
    .input(botInput)
    .output(computerStatusSchema)
    .errors(computerErrors)
    .handler(({ context, input, errors }) =>
      fromHermes(
        context,
        async (hub) => {
          if (setups.get(hub)?.endedAt === null) throw errors.SETUP_BUSY();
          const run: SetupRun = {
            bot: companyBot(hub, input.botId),
            userId: context.person.id,
            setup: { phase: "running", line: null, command: null, needsRoot: false },
            answer: null,
            endedAt: null,
          };
          setups.set(hub, run);
          try {
            const { command } = await display.installScreen(
              hub.install,
              profileName(hub, input.botId),
              {
                line: (text) => {
                  run.setup = { ...run.setup, line: text.slice(0, LINE_MAX) };
                },
                password: (answer) => {
                  run.answer = answer;
                  run.setup = { ...run.setup, phase: "password" };
                },
                done: (end) => setupEnded(run, end),
              },
            );
            run.setup = { ...run.setup, command };
          } catch (error) {
            if (setups.get(hub) === run) setups.delete(hub);
            refusal(error, errors);
          }
          return readComputer(hub, context.db, input.botId, callerOf(context));
        },
        input.botId,
      ),
    ),

  /**
   * Answers the setup's question for the server's sudo password; null declines it. The password
   * goes straight to Hermes in the answer and is kept nowhere.
   */
  answerSetup: superadminProcedure
    .input(botInput.extend({ password: setupPasswordSchema.nullable() }))
    .output(z.object({ answered: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      const run = setups.get(hub);
      const answer = run?.answer;
      if (
        !run ||
        !answer ||
        run.userId !== context.person.id ||
        run.bot !== companyBot(hub, input.botId)
      )
        return { answered: false };
      run.answer = null;
      run.setup = { ...run.setup, phase: "running" };
      answer(input.password);
      return { answered: true };
    }),
};
