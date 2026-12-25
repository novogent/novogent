import { openAccount } from "@novogent/auth/people";
import { user } from "@novogent/db/schema/auth";

import { accessFor } from "../access/access";
import type { Person, ServerContext } from "../context";
import { listRoutines } from "../routers/routines";
import {
  ONBOARDING_STEPS,
  type Onboarding,
  type OnboardingStep,
  type OnboardingStepState,
  type ReadinessItem,
  type ReadinessItemId,
  type WorkspacePurpose,
} from "../schemas/setup";
import { companyBots } from "./installations";
import { introductionNote } from "./introduction";
import { endRecord, readRecord, type OnboardingRecord } from "./onboarding-record";
import { shownName } from "./organization";
import { readItems, readsOf, type ReadinessContext } from "./readiness";
import { isOwnConversation } from "./shared";

// The owner's setup with the main Bot, after the welcome: which steps it has, how each stands, and
// the note that tells the Bot in the owner's own conversations. The Bot leads it there, so nothing
// here writes to a person.

/** What makes an installation safe to rely on; each is read, never marked. */
const SAFETY_ITEMS = ["backups", "phone", "remoteAccess"] as const satisfies ReadinessItemId[];

/** The steps of a purpose: only a team needs one for its Bots and plan. */
export const stepsFor = (purpose: WorkspacePurpose | null): OnboardingStep[] =>
  ONBOARDING_STEPS.filter((step) => step !== "team" || purpose === "company");

const waits = ({ state }: ReadinessItem) => state === "missing" || state === "attention";
const settled = ({ state }: ReadinessItem) => state === "ready" || state === "unsupported";

const safetyItems = (context: ReadinessContext) => readItems(readsOf(context), SAFETY_ITEMS);

const memoryItem = async (context: ReadinessContext) =>
  (await readItems(readsOf(context), ["memory"]))[0];

/** Whether a step nobody marked is done by what the workspace has now. */
async function isMet(context: ReadinessContext, step: OnboardingStep): Promise<boolean> {
  if (step === "team") return (await companyBots(context)).length > 1;
  if (step === "memory") return (await memoryItem(context))?.state === "ready";
  if (step === "safety") return (await safetyItems(context)).every(settled);
  return false;
}

async function stateOf(
  context: ReadinessContext,
  row: OnboardingRecord,
  step: OnboardingStep,
): Promise<OnboardingStepState> {
  const marked = row.settled[step];
  if (marked) return marked;
  // What cannot be read now is not known to be done.
  return (await isMet(context, step).catch(() => false)) ? "done" : "open";
}

/** The setup as the owner sees it; null while none was started. It ends once no step is open. */
export async function readOnboarding(context: ReadinessContext): Promise<Onboarding | null> {
  const row = await readRecord(context.db);
  if (!row) return null;
  const steps = await Promise.all(
    stepsFor(row.purpose).map(async (id) => ({ id, state: await stateOf(context, row, id) })),
  );
  const complete = !row.ended && steps.every(({ state }) => state !== "open");
  if (complete) await endRecord(context.db, "done");
  return {
    botId: row.botId,
    purpose: row.purpose,
    status: complete ? "done" : (row.ended ?? "running"),
    steps,
  };
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** A turn waits for the note, so a slow Bot's routines are left for a later turn. */
const ROUTINES_WAIT_MS = 2000;

const hasRoutine = async (context: ReadinessContext) =>
  (await listRoutines(context, undefined, AbortSignal.timeout(ROUTINES_WAIT_MS))).listing.routines
    .length > 0;

/** What makes a step matter now; the rest matter as soon as those before them are settled. */
const MOMENTS: Partial<
  Record<OnboardingStep, { when: string; come: (context: ReadinessContext) => Promise<boolean> }>
> = {
  memory: {
    when: "once a second Bot or a second person works here and needs what you know",
    come: async (context) =>
      (await context.db.select({ id: user.id }).from(user).where(openAccount).limit(2)).length >
        1 || (await companyBots(context)).length > 1,
  },
  safety: { when: "once the first routine exists", come: hasRoutine },
};

const NAMES: Record<OnboardingStep, string> = {
  firstWork: "a first piece of real work",
  preferences: "how you work with them",
  team: "a team and a plan",
  memory: "a shared memory",
  safety: "keeping the installation safe and reachable",
};

const PURPOSES: Record<WorkspacePurpose, string> = {
  personal: "a personal assistant",
  study: "study and research",
  freelance: "freelance work and projects",
  company: "a company or a team",
  custom: "something they describe themselves",
};

const HOW: Record<Exclude<OnboardingStep, "memory" | "safety">, string> = {
  firstWork:
    'What they ask for is this step. Until they name it, ask the one question that fits; the app shows them ways to start, so list none. Offer no settings before they have a result. Once they have it, run `setup.markStep` with `firstWork` and `done`, and in the same reply offer the settings on one card with `offer_settings`, filled from what this work showed of how they like it, as "Settings to offer" in references/company.md says. When the work fails, say so and leave the step open.',
  preferences:
    'Offer the settings that suit them on one card with `offer_settings`, filled from what you did for them so far, as "Settings to offer" in references/company.md says. The card settles this step. While one of your cards waits in this chat, send no second one.',
  team: "Work out a plan with them, as references/company.md says from its section 2 on. It settles once another Bot works beside you. Mark it skipped when they want no other Bot.",
};

const howToRemember = (item: ReadinessItem | undefined) =>
  `Follow "Setting it up" in references/memory.md: say in two sentences what it gives them, ask where it should run (this computer, Honcho's cloud service, their own server or Coolify, or a Honcho they have), take this computer when they do not know and it can run it, say what it costs, and on their yes do all you can of it yourself. ${item?.detail ?? "Read setup.readiness for how it stands."} It settles once memory is on.`;

function howToSecure(items: readonly ReadinessItem[]): string {
  const open = items.filter(waits).map(({ id, reason }) => `${id} (${reason})`);
  return `Still open: ${open.join(", ") || "read setup.readiness"}. Follow "Finishing the installation" in references/company.md for these. It settles once they are ready.`;
}

/** The note's text: what is behind, the one step ahead, what waits for its moment, and how to go on. */
function noteOf(
  owner: string,
  purpose: WorkspacePurpose | null,
  {
    behind,
    next,
    later,
    overdue,
  }: { behind: string[]; next: string; later: string[]; overdue: boolean },
): string {
  return [
    `# Setting up Novogent with ${owner}`,
    `${owner}, the owner, is still setting this workspace up, and you lead them through it.${purpose ? ` They want it for ${PURPOSES[purpose]}.` : ""}`,
    [
      ...(behind.length > 0 ? [`- Behind you: ${behind.join("; ")}.`] : []),
      `- Next: ${next}`,
      ...(later.length > 0 ? [`- Later: ${later.join("; ")}.`] : []),
      ...(overdue
        ? [
            "- The setup is a week old. Unless you already did in this chat, name the open steps in one line at the end of a reply and say that Settings, Setup lists them.",
          ]
        : []),
    ].join("\n"),
    [
      "- What they ask for comes first. Finish it, then bring up the next step in one or two sentences, never more than one step in a reply. Leave a later step until its moment, or until they ask to go on with the setup.",
      "- On a no, run `setup.markStep` with the step's id and `skipped`, and do not ask again. When they do not take it up, leave it until you have finished another piece of work for them.",
      "- When a result could come back every day or week, offer once to make it a routine.",
      "- When they connect an account, read a little of it, ten recent items at most, and propose one piece of work that names something real from it. Start it only when they say so, and send nothing.",
      "- When they name another assistant they used, or else once after the first piece of work, say in one sentence that [this page](/bring-over) brings over what it knows about them.",
      "- Before your first message to someone outside for them, say in one sentence that Bots send on their own and record each message, and that they can have them held to read first (`holdSends` with `offer_settings`).",
      "- When they want no more of the setup, run `setup.closeOnboarding`. Settings, Setup starts it again.",
      "- Never call these steps a list or name their ids to them.",
    ].join("\n"),
  ].join("\n\n");
}

/**
 * What a Bot is told before a turn of `person` in their own conversation with it: where the owner's
 * setup stands for the main Bot, or that the person is new here for the Bot they were invited to.
 * Empty for every other turn.
 */
export async function onboardingNote(
  server: ServerContext,
  botId: string,
  session: string,
  person: Person | null,
): Promise<{ text: string }> {
  if (!person) return { text: "" };
  const make = person.superadmin === true ? setupNote : introductionNote;
  const text = await make(server, botId, person);
  const told = text && (await isOwnConversation(server, botId, person.id, session));
  return { text: told ? text : "" };
}

/**
 * The first open step whose moment has come is the next one. Steps past it are named without being
 * read, so a turn waits only for what it needs.
 */
async function setupNote(server: ServerContext, botId: string, person: Person): Promise<string> {
  const row = await readRecord(server.db);
  if (!row || row.ended || row.botId !== botId) return "";
  const context: ReadinessContext = {
    ...server,
    session: null,
    bot: { profile: botId, person },
    person,
    access: await accessFor(server, person.id, botId),
  };
  const behind: string[] = [];
  const waiting: OnboardingStep[] = [];
  const steps = stepsFor(row.purpose);
  const later = (ids: OnboardingStep[]) =>
    ids.map((id) => {
      const moment = MOMENTS[id];
      return `${NAMES[id]} (\`${id}\`)${moment ? `, ${moment.when}` : ""}`;
    });
  const note = (next: string, after: OnboardingStep[]) =>
    noteOf(shownName(person.name), row.purpose, {
      behind,
      next,
      later: later([...waiting, ...after]),
      overdue: waiting.length > 0 && Date.now() - row.startedAt.getTime() > WEEK_MS,
    });
  for (const [at, step] of steps.entries()) {
    const state = await stateOf(context, row, step);
    if (state !== "open") {
      behind.push(`${NAMES[step]} (${state})`);
      continue;
    }
    const moment = MOMENTS[step];
    // A moment that cannot be read now has not come.
    if (moment && !(await moment.come(context).catch(() => false))) {
      waiting.push(step);
      continue;
    }
    const how =
      step === "safety"
        ? howToSecure(await safetyItems(context))
        : step === "memory"
          ? howToRemember(await memoryItem(context))
          : HOW[step];
    return note(
      `${NAMES[step]} (\`${step}\`). ${how}`,
      steps.slice(at + 1).filter((id) => !row.settled[id]),
    );
  }
  if (waiting.length > 0)
    return note(
      'nothing now. Do what they ask for. When they ask to go on with the setup, take the first of the later steps: the memory as "Setting it up" in references/memory.md says, the installation as "Finishing the installation" in references/company.md says.',
      [],
    );
  await endRecord(server.db, "done");
  return "";
}
