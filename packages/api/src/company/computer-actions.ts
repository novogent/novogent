import {
  display,
  signIns,
  terminalBackends,
  type BotConnection,
  type HermesHub,
} from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";
import { digest } from "../files/attachments";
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
  type ComputerControl,
  type ComputerSetup,
  type CommandPlaces,
  type ComputerStatus,
} from "../schemas/computer";

// The browser page key is public to the page. A different sign-in must never inherit its lease.
export function screenOwner(
  botId: string,
  userId: string,
  authority: { session: string } | { bot: string },
) {
  return digest(Buffer.from(JSON.stringify([botId, userId, authority])));
}
const owner = z.string().regex(/^[a-f0-9]{64}$/);
const viewer = viewerKeySchema;
const screenChange = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("status"), owner: owner.nullable(), viewer: viewer.optional() }),
  z.strictObject({ kind: z.literal("start"), owner: owner.nullable(), viewer: viewer.optional() }),
  z.strictObject({ kind: z.literal("stop"), owner: owner.nullable(), force: z.boolean() }),
  z.strictObject({ kind: z.literal("take"), owner, viewer, reason: z.string() }),
  z.strictObject({ kind: z.literal("give"), owner, viewer, force: z.boolean() }),
  z.strictObject({ kind: z.literal("setup"), owner }),
]);
export const computerAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("screen"), change: screenChange }),
  z.strictObject({ op: z.literal("still") }),
  z.strictObject({ op: z.literal("settings"), on: z.boolean().optional() }),
  z.strictObject({ op: z.literal("places") }),
  z.strictObject({
    op: z.literal("move"),
    place: commandPlaceNameSchema,
    actor: z.enum(["person", "bot"]),
  }),
  z.strictObject({ op: z.literal("answer"), owner, password: setupPasswordSchema.nullable() }),
  z.strictObject({ op: z.literal("signIns") }),
  z.strictObject({ op: z.literal("signedIn"), site: siteNameSchema }),
  z.strictObject({ op: z.literal("signOut"), site: siteNameSchema }),
]);
export type ComputerAction = z.infer<typeof computerAction>;
export const computerResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("screen"), status: computerStatusSchema }),
  z.strictObject({ op: z.literal("still"), still: computerStillSchema }),
  z.strictObject({ op: z.literal("settings"), settings: computerSettingsSchema }),
  z.strictObject({ op: z.literal("places"), places: commandPlacesSchema }),
  z.strictObject({ op: z.literal("move"), places: commandPlacesSchema }),
  z.strictObject({ op: z.literal("answer"), answered: z.boolean() }),
  z.strictObject({ op: z.literal("signIns"), signIns: computerSignInsSchema }),
  z.strictObject({ op: z.literal("signedIn"), kept: z.boolean() }),
  z.strictObject({ op: z.literal("signOut"), end: computerSignOutSchema }),
  z.strictObject({
    op: z.literal("refused"),
    reason: z.enum([
      "not_running",
      "not_yours",
      "busy",
      "unavailable",
      "starting",
      "not_ready",
      "own_device",
      "unknown",
    ]),
  }),
]);
export type ComputerResult = z.infer<typeof computerResult>;

/** Hermes's own places that hold a Bot's commands apart from this machine and every other one. */
export const CONTAINED: ReadonlySet<string> = new Set(["docker", "modal", "daytona"]);

/**
 * Whether a Bot may move commands from `active` to `target`: only from this machine into a
 * container. The place is what holds a Bot whose outside reading went wrong, so an owner alone
 * takes one out, changes it for another, or names a server or a plugin's place.
 */
const botMayMove = (active: string | undefined, target: string) =>
  active === target || (active === "local" && CONTAINED.has(target));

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
  caller: { userId: string | null; viewer?: string | undefined },
): ComputerStatus {
  return {
    availability: "available",
    supported: status.supported,
    installed: status.installed,
    running: status.running,
    control: controlOf(bot, status.lease, caller.userId, caller.viewer),
    since: status.lease.since > 0 ? Math.round(status.lease.since * 1000) : null,
    reason: status.lease.reason,
    ask: null,
    blocker: status.blocker,
    size: status.size,
    missing: status.missing,
    placement: status.placement,
    memoryAvailableMb: status.memoryAvailableMb,
    canSetUp: false,
    setup: currentSetup(hub, bot, caller.userId),
  };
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
async function beginSetup(
  hub: HermesHub,
  bot: BotConnection,
  userId: string,
  lifetime?: AbortSignal,
) {
  if (setups.get(hub)?.endedAt === null) throw new display.ScreenError("busy");
  const run: SetupRun = {
    bot,
    userId,
    setup: { phase: "running", line: null, command: null, needsRoot: false },
    answer: null,
    endedAt: null,
  };
  setups.set(hub, run);
  try {
    const { command } = await display.installScreen(
      hub.install,
      bot.profile,
      {
        line: (text) => {
          run.setup = { ...run.setup, line: text.slice(0, LINE_MAX) };
        },
        password: (answer) => {
          if (lifetime?.aborted || !hub.isCurrent(bot)) return answer(null);
          run.answer = answer;
          run.setup = { ...run.setup, phase: "password" };
        },
        done: (end) => setupEnded(run, end),
      },
      lifetime,
    );
    run.setup = { ...run.setup, command };
  } catch (error) {
    if (setups.get(hub) === run) setups.delete(hub);
    throw error;
  }
}

async function changeScreen(
  hub: HermesHub,
  bot: BotConnection,
  change: z.infer<typeof screenChange>,
  lifetime?: AbortSignal,
) {
  const caller = { userId: change.owner, viewer: "viewer" in change ? change.viewer : undefined };
  switch (change.kind) {
    case "setup":
      await beginSetup(hub, bot, change.owner, lifetime);
      break;
    case "take": {
      const viewer = viewerOf(bot, change.viewer, change.owner);
      const viewerId = viewer.viewerId ?? (await display.observeViewer(bot, viewer));
      await display.takeScreen(bot, viewerId, change.reason).catch(async (error: unknown) => {
        if (!(error instanceof display.ScreenError) || error.reason !== "not_yours") throw error;
        await display.takeScreen(bot, await display.observeViewer(bot, viewer), change.reason);
      });
      break;
    }
    case "give": {
      viewerOf(bot, change.viewer, change.owner);
      const { lease } = await display.screenStatus(bot);
      if (lease.holder === "person") {
        const holder = display.screenViewers.holderOf(bot, lease);
        const own = holder?.owner === change.owner ? viewerOf(bot, holder.key, change.owner) : null;
        if (own?.viewerId) await display.returnScreen(bot, { viewerId: own.viewerId });
        else if (change.force) await display.returnScreen(bot, { force: true });
        else throw new display.ScreenError("not_yours");
      }
      break;
    }
    case "start":
      return toComputer(hub, bot, await display.startScreen(bot), caller);
    case "stop":
      return toComputer(hub, bot, await display.stopScreen(bot, change.force), caller);
    case "status":
      break;
  }
  return toComputer(hub, bot, await display.screenStatus(bot), caller);
}

export async function executeComputer(
  hub: HermesHub,
  profile: string,
  input: ComputerAction,
  lifetime?: AbortSignal,
): Promise<ComputerResult> {
  const bot = hub.bot(profile);
  const { op } = input;
  try {
    switch (op) {
      case "screen":
        return { op, status: await changeScreen(hub, bot, input.change, lifetime) };
      case "still":
        return { op, still: await display.screenStill(bot) };
      case "settings": {
        if (input.on !== undefined) await display.setBrowserOnScreen(hub.api, profile, input.on);
        return {
          op,
          settings: {
            browserOnScreen:
              input.on ?? (await display.screenSettings(hub.api, profile)).browserOnScreen,
          },
        };
      }
      case "places": {
        const { backends } = await terminalBackends.listBackends(hub.api, profile);
        return { op, places: placesOf(backends) };
      }
      case "move": {
        const { active, backends } = await terminalBackends.listBackends(hub.api, profile);
        if (input.actor === "bot" && !botMayMove(active, input.place))
          return { op: "refused", reason: "own_device" };
        const target = backends.find((backend) => backend.name === input.place);
        if (!target) return { op: "refused", reason: "unknown" };
        if (!target.active) {
          if (target.status !== "ready") return { op: "refused", reason: "not_ready" };
          if (display.screenStarting(bot)) return { op: "refused", reason: "starting" };
          await display.stopScreenForMove(bot);
        }
        const written = await terminalBackends.selectBackend(hub.api, profile, input.place);
        await bot.reattach().catch(() => undefined);
        return { op, places: placesOf(backends, written) };
      }
      case "answer": {
        const run = setups.get(hub);
        if (!run?.answer || run.userId !== input.owner || run.bot !== bot)
          return { op, answered: false };
        const answer = run.answer;
        run.answer = null;
        run.setup = { ...run.setup, phase: "running" };
        answer(input.password);
        return { op, answered: true };
      }
      case "signIns":
        return { op, signIns: await signIns.listSignIns(hub, profile) };
      case "signedIn":
        return { op, kept: await signIns.addSignIn(hub, profile, input.site) };
      case "signOut":
        return { op, end: await signIns.endSignIn(hub, profile, input.site) };
    }
  } catch (error) {
    if (error instanceof display.ScreenError && error.reason !== "failed") {
      if (op === "screen" && input.change.kind === "status" && error.reason === "unavailable")
        return { op, status: { availability: "unavailable" } };
      return { op: "refused", reason: error.reason };
    }
    if (error instanceof terminalBackends.BackendRefused)
      return { op: "refused", reason: "unknown" };
    if (error instanceof ORPCError) throw error;
    throw new ORPCError("BAD_GATEWAY");
  }
}
