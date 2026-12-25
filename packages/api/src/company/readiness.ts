import { openOwner } from "@novogent/auth/people";
import { user } from "@novogent/db/schema/auth";
import { setup, type HermesHub } from "@novogent/hermes";
import { readAccess } from "@novogent/installer/access";
import { canBackUp, readBackupSettings, restoreWay } from "@novogent/installer/backup";
import { call } from "@orpc/server";

import { freshBots } from "../bot-record";
import type { Access } from "../access/access";
import type { Context, Person } from "../context";
import { outlivedSince } from "../hermes-outlived";
import { updateInfo } from "../hermes-update";
import { memoryHost } from "../memory/host";
import { notifierFor } from "../push/notifier";
import { abilitiesRouter, SET_UP_WITH } from "../routers/abilities";
import { computerRouter } from "../routers/computer";
import { memoryRouter } from "../routers/memory";
import { messagingRouter } from "../routers/messaging";
import { voiceRouter } from "../routers/voice";
import type { ToolFamily, ToolService } from "../schemas/abilities";
import { companyMain } from "../schemas/bot-id";
import type { Bot } from "../schemas/bots";
import {
  READINESS_ITEMS,
  type FixInput,
  type Readiness,
  type ReadinessFix,
  type ReadinessItem,
  type ReadinessItemId,
} from "../schemas/setup";
import { companyBots } from "./installations";
import { isNewCompany, readCompanyFacts } from "./setup";

// How ready the installation is, one item per capability. Every item reads the procedure or module
// that owns its status (the procedure itself where any caller may read it, the owner's own read
// where only an owner may), so this file decides only what each status means for the setup. A read
// that fails leaves its item `unknown` and the rest still answer.

export type ReadinessContext = Context & { person: Person | null; access: Access };

/** Nothing is missing while these are not set up. */
const OPTIONAL: ReadonlySet<ReadinessItemId> = new Set([
  "company",
  "messaging",
  "voice",
  "computer",
]);

type Shape = Pick<ReadinessItem, "state" | "reason" | "detail"> &
  Partial<Pick<ReadinessItem, "bots" | "count" | "fixes">>;

export interface Reads {
  context: ReadinessContext;
  hub: () => Promise<HermesHub>;
  bots: () => Promise<Bot[]>;
  main: () => Promise<Bot>;
}

const once = <T>(make: () => Promise<T>): (() => Promise<T>) => {
  let made: Promise<T> | null = null;
  return () => (made ??= make());
};

const fix = (
  action: string | null,
  input: FixInput,
  botId: string | null = null,
  subject: string | null = null,
): ReadinessFix => ({ action, input, botId, subject });

const named = (bots: readonly Bot[]) => bots.map((bot) => ({ id: bot.id, name: bot.name }));

const sentence = new Intl.ListFormat("en", { style: "long", type: "conjunction" });
const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

async function mainModel(reads: Reads): Promise<Shape> {
  const [model, main] = await Promise.all([setup.modelReadiness(await reads.hub()), reads.main()]);
  if (model === "unknown") return unread();
  if (model === "ready")
    return {
      state: "ready",
      reason: "modelReady",
      detail: `The main Bot, ${main.name}, has a model it can think with.`,
      bots: named([main]),
    };
  return {
    state: "missing",
    reason: "modelMissing",
    detail:
      'The main Bot needs a model on its own computer. Use home "primary" with accounts.addKey (ask for the key with request_secret) or accounts.signInStart for a browser sign-in.',
    bots: named([main]),
    fixes: [fix("accounts.addKey", "key"), fix("accounts.signInStart", "browser")],
  };
}

async function botModels(reads: Reads): Promise<Shape> {
  const without = (await reads.bots()).filter((bot) => !bot.isDefault && bot.model === null);
  if (without.length === 0)
    return { state: "ready", reason: "botModelsReady", detail: "Every Bot has a model." };
  const names = sentence.format(without.map((bot) => bot.name));
  return {
    state: "missing",
    reason: "botModelsMissing",
    detail: `${names} ${plural(without.length, "has", "have")} no model. Give each one with models.set, from the models models.options lists for it.`,
    bots: named(without),
    count: without.length,
    fixes: without.map((bot) => fix("models.set", "none", bot.id)),
  };
}

const EASE: Record<FixInput, number> = { none: 0, key: 1, decision: 2, phone: 3, browser: 4 };

const serviceInput = (service: ToolService): FixInput =>
  service.state === "elsewhere"
    ? "browser"
    : service.state === "values" && service.fields.some((field) => field.secret && !field.set)
      ? "key"
      : "none";

/** What one family that is on but not ready needs, and the words for it. */
async function toolFix(
  reads: Reads,
  bot: Bot,
  family: ToolFamily,
): Promise<{ fix: ReadinessFix; words: string }> {
  const owner = SET_UP_WITH[family.name];
  const at = `${family.label} for ${bot.name}`;
  if (owner)
    return {
      fix: fix(owner, "decision", bot.id, family.name),
      words: `${at} is set up for every Bot with ${owner}`,
    };
  const setup = await call(
    abilitiesRouter.toolSetup,
    { botId: bot.id, name: family.name },
    { context: reads.context },
  );
  const best = setup.services
    .map((service) => ({ service, input: serviceInput(service) }))
    .sort(
      (a, b) =>
        EASE[a.input] - EASE[b.input] || Number(b.service.chosen) - Number(a.service.chosen),
    )
    .at(0);
  // Its service has what it needs; the computer the Bot works on does not.
  if (family.blocked && setup.why)
    return {
      fix: fix("abilities.setTool", "decision", bot.id, family.name),
      words: `${at} cannot run where the Bot works: ${setup.why}`,
    };
  if (!best)
    return {
      fix: fix("abilities.setTool", "decision", bot.id, family.name),
      words: `${at} has no service to set up; keep it or turn it off with abilities.setTool`,
    };
  const service = best.service.name;
  if (best.input === "browser")
    return {
      fix: fix(null, "browser", bot.id, family.name),
      words: `${at} needs a sign-in outside Novogent (${service})`,
    };
  return {
    fix: fix("abilities.setUpTool", best.input, bot.id, family.name),
    words:
      best.input === "key"
        ? `${at} needs a key for ${service}: abilities.setUpTool, with the key asked for by request_secret`
        : `${at} is set up with abilities.setUpTool (${service})`,
  };
}

async function tools(reads: Reads): Promise<Shape> {
  const bots = await reads.bots();
  const waiting = (
    await Promise.all(
      bots.map(async (bot) => {
        const families = await call(
          abilitiesRouter.tools,
          { botId: bot.id },
          { context: reads.context },
        );
        return Promise.all(
          families
            .filter((family) => family.on && !family.ready)
            .map(async (family) => ({ bot, ...(await toolFix(reads, bot, family)) })),
        );
      }),
    )
  ).flat();
  if (waiting.length === 0)
    return { state: "ready", reason: "toolsReady", detail: "Every tool a Bot has on is ready." };
  const concerned = bots.filter((bot) => waiting.some((each) => each.bot.id === bot.id));
  return {
    state: "attention",
    reason: "toolsWaiting",
    detail: `${waiting.length} ${plural(waiting.length, "tool a Bot has on is", "tools Bots have on are")} not ready: ${waiting.map((each) => each.words).join("; ")}. abilities.toolSetup shows what each one needs.`,
    bots: named(concerned),
    count: waiting.length,
    fixes: waiting.map((each) => each.fix),
  };
}

const NO_DOCKER = new Set(["noDocker", "dockerStopped", "dockerDenied"]);
const CONNECT =
  "connect a memory service (Honcho) that runs elsewhere, such as its cloud service, a server or Coolify, with memory.connect, which takes its address and keys (references/memory.md)";

async function memory(reads: Reads): Promise<Shape> {
  const [service, host] = await Promise.all([
    call(memoryRouter.service, undefined, { context: reads.context }),
    memoryHost(reads.context),
  ]);
  if (service.on && service.silentSince !== null)
    return {
      state: "attention",
      reason: "memorySilent",
      detail: `Company memory is on, but its memory service (Honcho) has not answered since ${new Date(service.silentSince).toISOString()}, so Bots work without what it holds. ${
        host.installed
          ? "It runs in Docker on this server: a Bot whose commands run on this computer checks that Docker and the service's containers run and starts them again."
          : "It runs elsewhere: check that its address answers and that its key still works."
      } references/memory.md says how.`,
    };
  if (service.on)
    return { state: "ready", reason: "memoryOn", detail: "Company memory is on for every Bot." };
  if (host.setup.state === "running")
    return {
      state: "attention",
      reason: "memorySettingUp",
      detail: "Company memory is being set up on this server now.",
    };
  if (host.setup.state === "failed")
    return {
      state: "missing",
      reason: "memorySetupFailed",
      detail: `Setting company memory up on this server failed (${host.setup.problem}). Try memory.setUpHere again, or ${CONNECT}.`,
      fixes: [fix("memory.setUpHere", "none"), fix("memory.connect", "key")],
    };
  if (host.blocked === null)
    return {
      state: "missing",
      reason: "memoryHere",
      detail:
        "Company memory is off. This computer can run its memory service (Honcho) in Docker: once memory.model names both of its models, memory.setUpHere sets it up, makes its keys and turns memory on for every Bot.",
      fixes: [fix("memory.setUpHere", "none")],
    };
  if (NO_DOCKER.has(host.blocked))
    return {
      state: "missing",
      reason: "memoryDocker",
      detail: `Company memory is off. This computer could run its memory service in Docker, but Docker is not installed, not running or not open to Novogent here. A Bot whose commands run on this computer installs or starts it, as references/memory.md says, and then runs memory.setUpHere. Or ${CONNECT}.`,
      fixes: [fix("memory.setUpHere", "none"), fix("memory.connect", "key")],
    };
  return {
    state: "missing",
    reason: "memoryOutside",
    detail: `Company memory is off. Novogent runs its memory service itself only on an installed server on Linux or macOS, which this is not: ${CONNECT}.`,
    fixes: [fix("memory.connect", "key")],
  };
}

async function remoteAccess(reads: Reads): Promise<Shape> {
  const home = reads.context.installation;
  const found = home ? await readAccess(home) : null;
  if (!found)
    return {
      state: "unsupported",
      reason: "remoteNotInstalled",
      detail:
        "This server runs without Novogent's installer (a container or development), so how people reach it is set where it runs.",
    };
  const change =
    "An owner opens Settings, Remote access (/settings/remote-access) on their own device and sets up a way from anywhere: a Cloudflare tunnel (a sign-in in a browser), Tailscale or the company's own domain. No Bot does it for them";
  if (found.access.kind === "local")
    return {
      state: "missing",
      reason: "remoteLocal",
      detail: `Only this computer reaches Novogent; people's phones and other computers cannot. ${change}.`,
      fixes: [fix(null, "decision")],
    };
  if (found.access.kind === "lan")
    return {
      state: "attention",
      reason: "remoteLan",
      detail: `People reach Novogent at ${found.url} on this network only, not away from it. ${change}.`,
      fixes: [fix(null, "decision")],
    };
  return {
    state: "ready",
    reason: "remoteReady",
    detail: `People reach Novogent at ${found.url}.`,
  };
}

async function backups(reads: Reads): Promise<Shape> {
  const home = reads.context.installation;
  if (!home || !canBackUp(home))
    return {
      state: "unsupported",
      reason: "backupsUnavailable",
      detail: "This server keeps no backups: nothing tells it where the company's data is.",
    };
  const settings = readBackupSettings(home);
  const run = fix("backups.run", "none");
  if (!settings.recipient)
    return {
      state: "missing",
      reason: "backupsNoKey",
      detail:
        "Backups are not set up. The owner makes the recovery key in Settings, Backups and keeps it somewhere safe; backups run only once it exists.",
      fixes: [fix("backups.newKey", "decision")],
    };
  if (!settings.on)
    return {
      state: "missing",
      reason: "backupsOff",
      detail:
        "Backups are off; the recovery key is made. backups.turnOn turns them on and backs up right away.",
      fixes: [fix("backups.turnOn", "none")],
    };
  const last = settings.last;
  if (!last)
    return {
      state: "attention",
      reason: "backupsNotYet",
      detail: "Backups are on, but none has run yet; backups.run makes one now.",
      fixes: [run],
    };
  if (last.problem)
    return {
      state: "attention",
      reason: "backupsFailed",
      detail: `The last backup, at ${last.at}, failed (${last.problem}); backups.run tries again.`,
      fixes: [run],
    };
  if (restoreWay(home) === "restart" && !settings.s3)
    return {
      state: "attention",
      reason: "backupsSameVolume",
      detail:
        "Backups run, but Novogent runs in a container and keeps them in the same volume as the company, so losing that volume loses them too. Copy them to S3-compatible storage with backups.setS3 (its secret key asked for with request_secret); until then the owner downloads one in Settings, Backups after each change that matters.",
      fixes: [fix("backups.setS3", "key"), fix("backups.setFolder", "decision")],
    };
  if (!settings.folder && !settings.s3)
    return {
      state: "attention",
      reason: "backupsOnlyHere",
      detail:
        "Backups run, but every one stays on this machine, so a lost disk takes them too. Add a copy elsewhere: S3-compatible storage with backups.setS3 (its secret key asked for with request_secret), or a folder on another disk with backups.setFolder.",
      fixes: [fix("backups.setS3", "key"), fix("backups.setFolder", "decision")],
    };
  if (last.folder === "failed" || last.s3 === "failed")
    return {
      state: "attention",
      reason: "backupsCopyFailed",
      detail: `The last backup, at ${last.at}, was made, but its copy off this machine failed; backups.run tries again.`,
      fixes: [run],
    };
  return {
    state: "ready",
    reason: "backupsReady",
    detail: `Backups run on schedule; the last one, at ${last.at}, was copied off this machine.`,
  };
}

async function phone(reads: Reads): Promise<Shape> {
  const { db } = reads.context;
  const owners = await db.select({ id: user.id }).from(user).where(openOwner);
  const notifier = notifierFor(db);
  const overviews = await Promise.all(owners.map((owner) => notifier.overview(owner.id)));
  const devices = overviews.flatMap((overview) => overview.devices.filter((each) => each.enabled));
  if (devices.length > 0)
    return {
      state: "ready",
      reason: "phoneReady",
      detail: `An owner gets notifications on ${devices.length} ${plural(devices.length, "device", "devices")}.`,
      count: devices.length,
    };
  return {
    state: "missing",
    reason: "phoneMissing",
    detail:
      "No owner gets notifications, so questions and decisions wait unseen. The owner opens Novogent on their phone and turns notifications on in Settings, Notifications; the phone signs itself up (notifications.register).",
    fixes: [fix("notifications.register", "phone")],
  };
}

async function company(reads: Reads): Promise<Shape> {
  const facts = await readCompanyFacts(reads.context.db, await reads.hub());
  if (!facts) return unread();
  if (isNewCompany(facts))
    return {
      state: "ready",
      reason: "companyNew",
      detail: "The main Bot can work alone. Offer a workspace plan only when requested.",
    };
  return {
    state: "ready",
    reason: "companyReady",
    detail: `The workspace has ${facts.bots} ${plural(facts.bots, "Bot", "Bots")} and ${facts.policySaved ? "its own operating policy" : "the default operating policy"}. Goals are optional.`,
  };
}

async function hermes(reads: Reads): Promise<Shape> {
  const info = await updateInfo(reads.context);
  const version = info.current ? `Hermes ${info.current}` : "Hermes";
  if (info.updating)
    return { state: "attention", reason: "hermesUpdating", detail: `${version} is updating now.` };
  const outlived = outlivedSince(await reads.hub());
  if (outlived !== null)
    return {
      state: "attention",
      reason: "hermesOutlived",
      detail: `${version} is installed, but the process that runs the Bots is still the older one, seen since ${new Date(outlived).toISOString()}, so tasks and routines may fail. Novogent restarts it by itself once no Bot works; messaging.restartGateway does it now and interrupts them.`,
      fixes: [fix("messaging.restartGateway", "decision")],
    };
  if (info.untested?.affected.length)
    return {
      state: "attention",
      reason: "hermesAffects",
      detail: `${version} is newer than any this Novogent was tested with and no longer serves what these parts call: ${info.untested.affected.map(({ part, calls }) => `${part} (${calls.join(", ")})`).join("; ")}. A Novogent update that supports it fixes them; Novogent cannot take Hermes back.`,
      fixes: [fix(null, "decision")],
    };
  if (info.available && !info.tested)
    return {
      state: "ready",
      reason: "hermesUntested",
      detail: `${version} works with this Novogent. ${info.target ? `Hermes ${info.target}` : "A newer Hermes"} is out, and this Novogent was not tested with it: do not propose it; a Novogent update brings the support. An owner who asks for it anyway hears that first (settings.updateHermes with untested).`,
    };
  if (!info.available)
    return { state: "ready", reason: "hermesCurrent", detail: `${version} is the newest.` };
  const behind = info.behind ? ` (${info.behind} changes behind)` : "";
  if (info.way === "here")
    return {
      state: "attention",
      reason: "hermesUpdate",
      detail: `A newer Hermes is out${behind}. settings.updateHermes updates it; Bots' work waits or stops and Novogent restarts, so the owner picks the moment.`,
      fixes: [fix("settings.updateHermes", "decision")],
    };
  return {
    state: "attention",
    reason: "hermesUpdateElsewhere",
    detail: `A newer Hermes is out${behind}; what runs Hermes updates it, not Novogent.${info.hermesSays ? ` Hermes says: ${info.hermesSays}` : ""}`,
    fixes: [fix(null, "decision")],
  };
}

/** A messaging app of one Bot as its Messaging page shows it. */
interface App {
  bot: Bot;
  id: string;
  name: string;
  state: "off" | "incomplete" | "starting" | "on" | "problem";
  problem: "gateway_off" | "startup_failed" | "not_answering" | "unlinked" | null;
}

function appFix(app: App): { fix: ReadinessFix; words: string } {
  const at = `${app.name} for ${app.bot.name}`;
  const own = (action: string, input: FixInput, words: string) => ({
    fix: fix(action, input, app.bot.id, app.id),
    words: `${at} ${words}`,
  });
  if (app.state === "incomplete")
    return own("messaging.savePlatform", "key", "needs its settings (messaging.savePlatform)");
  if (app.problem === "unlinked")
    return own("messaging.whatsAppStart", "phone", "is unlinked: scan a new code with the phone");
  if (app.problem === "gateway_off")
    return own("messaging.startGateway", "none", "waits for messaging to start");
  return own("messaging.restartGateway", "none", "does not answer");
}

async function messaging(reads: Reads): Promise<Shape> {
  const bots = await reads.bots();
  const apps = (
    await Promise.all(
      bots.map(async (bot): Promise<App[]> => {
        const found = await call(
          messagingRouter.overview,
          { botId: bot.id },
          { context: reads.context },
        );
        return [
          { bot, id: "telegram", name: "Telegram", ...found.channels.telegram },
          { bot, id: "whatsapp", name: "WhatsApp", ...found.channels.whatsapp },
          ...found.platforms.map((platform) => ({ bot, ...platform })),
        ];
      }),
    )
  ).flat();
  const troubled = apps.filter((app) => app.state === "problem" || app.state === "incomplete");
  if (troubled.length > 0) {
    const fixes = troubled.map(appFix);
    return {
      state: "attention",
      reason: "messagingProblem",
      detail: `${fixes.map((each) => each.words).join("; ")}.`,
      bots: named(bots.filter((bot) => troubled.some((app) => app.bot.id === bot.id))),
      count: troubled.length,
      fixes: fixes.map((each) => each.fix),
    };
  }
  const connected = apps.filter((app) => app.state === "on" || app.state === "starting");
  if (connected.length > 0)
    return {
      state: "ready",
      reason: "messagingConnected",
      detail: `Connected: ${sentence.format(connected.map((app) => `${app.name} for ${app.bot.name}`))}.`,
      bots: named(bots.filter((bot) => connected.some((app) => app.bot.id === bot.id))),
      count: connected.length,
    };
  return {
    state: "ready",
    reason: "messagingNone",
    detail:
      "No messaging app is connected, which is optional: connect Telegram, WhatsApp or another app only when the owner wants people to message Bots there (messaging.telegramStart, messaging.whatsAppStart, messaging.savePlatform).",
  };
}

async function voice(reads: Reads): Promise<Shape> {
  const main = await reads.main();
  const status = await call(voiceRouter.status, { botId: main.id }, { context: reads.context });
  if (status.hears && status.speaks)
    return { state: "ready", reason: "voiceReady", detail: "Bots hear speech and speak." };
  if (status.settingUp)
    return {
      state: "attention",
      reason: "voiceSettingUp",
      detail: "Hermes's own voice is being installed on the server now.",
    };
  if (status.inUse !== "hermes")
    return {
      state: "attention",
      reason: "voiceBroken",
      detail:
        "The voice Bots use cannot hear or speak yet. voice.choose picks it again with its key, or Hermes's own free voice.",
      fixes: [fix("voice.choose", status.inUse === "other" ? "decision" : "key")],
    };
  return {
    state: "ready",
    reason: "voiceOff",
    detail:
      "Bots cannot hear speech yet, which is optional: voice.setUp installs Hermes's own free hearing on the server once, or voice.choose picks a service's voice with its key.",
  };
}

async function computer(reads: Reads): Promise<Shape> {
  const main = await reads.main();
  const status = await call(computerRouter.status, { botId: main.id }, { context: reads.context });
  if (status.availability === "unavailable")
    return {
      state: "unsupported",
      reason: "computerUnavailable",
      detail: "This Hermes gives Bots no computer of their own.",
    };
  if (!status.supported)
    return {
      state: "unsupported",
      reason: "computerNotLinux",
      detail:
        "This server is not Linux, so it gives Bots no computer itself; a Bot whose commands run in a Docker container (computer.setCommandPlace) has one there.",
    };
  if (status.installed)
    return {
      state: "ready",
      reason: "computerReady",
      detail: "Bots' computer is set up on the server.",
    };
  return {
    state: "ready",
    reason: "computerOff",
    detail:
      "Bots have no computer of their own, which is optional: when a Bot needs a screen, computer.setUp installs its desktop programs once for every Bot (about 200 MB; the server may ask the owner for its password).",
  };
}

const unread = (): Shape => ({
  state: "unknown",
  reason: "unread",
  detail:
    "Could not be read now: Hermes or the server did not answer. Read setup.readiness again later.",
});

const READERS: Record<ReadinessItemId, (reads: Reads) => Promise<Shape>> = {
  mainModel,
  botModels,
  tools,
  memory,
  remoteAccess,
  backups,
  phone,
  company,
  hermes,
  messaging,
  voice,
  computer,
};

/**
 * A member reads whether an item is ready and nothing of how: the details name addresses, backup
 * places and Bots the member may not see.
 */
function forMember(item: ReadinessItem): ReadinessItem {
  if (item.state === "unknown" || item.state === "unsupported")
    return { ...item, bots: [], count: 0, fixes: [] };
  const ready = item.state === "ready";
  return {
    ...item,
    reason: ready ? "ownerReady" : "ownerNotReady",
    detail: ready
      ? "Ready."
      : "Not ready yet; an owner of the installation sets it up in Settings.",
    bots: [],
    count: 0,
    fixes: [],
  };
}

/** What the items are read from; each part is read once however many items need it. */
export function readsOf(context: ReadinessContext): Reads {
  const hub = once(() => context.hermes());
  const bots = once(() => companyBots(context));
  const main = once(async () => {
    const listed = await freshBots(await hub());
    const found = companyMain(listed);
    if (!found) throw new Error("Cannot identify the main Bot");
    return found;
  });
  return { context, hub, bots, main };
}

/** The items of `ids` as an owner reads them. */
export async function readItems(
  reads: Reads,
  ids: readonly ReadinessItemId[],
): Promise<ReadinessItem[]> {
  const failed: string[] = [];
  const items = await Promise.all(
    ids.map(async (id): Promise<ReadinessItem> => {
      const shape = await READERS[id](reads).catch((error: unknown) => {
        failed.push(`${id} (${error instanceof Error ? error.message : String(error)})`);
        return unread();
      });
      return { id, optional: OPTIONAL.has(id), bots: [], count: 0, fixes: [], ...shape };
    }),
  );
  // @allow-console
  if (failed.length > 0) console.error(`Readiness could not read ${failed.join(", ")}`);
  return items;
}

/** How ready the installation is, every item read at once. */
export async function readReadiness(context: ReadinessContext): Promise<Readiness> {
  const reads = readsOf(context);
  const items = await readItems(reads, READINESS_ITEMS);
  const found = await reads.main().catch(() => null);
  const { owner } = context.access;
  return {
    main: found && context.access.sees(found.id) ? { id: found.id, name: found.name } : null,
    items: owner ? items : items.map(forMember),
  };
}
