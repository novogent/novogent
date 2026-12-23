import { accessFor } from "../access/access";
import type { Person, ServerContext } from "../context";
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

const NAMES: Record<OnboardingStep, string> = {
  preferences: "how you work with them",
  firstWork: "a first piece of real work",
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
  preferences:
    'Offer the settings that suit them on one card with `offer_settings`, as "Settings to offer" in references/company.md says. The card settles this step. While one of your cards waits in this chat, send no second one.',
  firstWork:
    "Ask what to start with, unless they said it, and finish one real piece of work for them. Mark it done once they have the result.",
  team: "Work out a plan with them, as references/company.md says from its section 2 on. It settles once another Bot works beside you. Mark it skipped when they want no other Bot.",
};

const howToRemember = (item: ReadinessItem | undefined) =>
  `Follow "Setting it up" in references/memory.md: say in two sentences what it gives them, ask where it should run (this computer, Honcho's cloud service, their own server or Coolify, or a Honcho they have), take this computer when they do not know and it can run it, say what it costs, and on their yes do all you can of it yourself. ${item?.detail ?? "Read setup.readiness for how it stands."} It settles once memory is on.`;

function howToSecure(items: readonly ReadinessItem[]): string {
  const open = items.filter(waits).map(({ id, reason }) => `${id} (${reason})`);
  return `Still open: ${open.join(", ") || "read setup.readiness"}. Follow "Finishing the installation" in references/company.md for these. It settles once they are ready.`;
}

/** The note's text: what is behind, the one step ahead, and how to bring it up. */
function noteOf(
  owner: string,
  purpose: WorkspacePurpose | null,
  { behind, next, later }: { behind: string[]; next: string; later: string[] },
): string {
  return [
    `# Setting up Novogent with ${owner}`,
    `${owner}, the owner, is still setting this workspace up, and you lead them through it.${purpose ? ` They want it for ${PURPOSES[purpose]}.` : ""}`,
    [
      ...(behind.length > 0 ? [`- Behind you: ${behind.join("; ")}.`] : []),
      `- Next: ${next}`,
      ...(later.length > 0 ? [`- Later: ${later.join("; ")}.`] : []),
    ].join("\n"),
    [
      "- What they ask for comes first. Finish it, then bring up the next step in one or two sentences, never more than one step in a reply.",
      "- On a no, run `setup.markStep` with the step's id and `skipped`. When they do not take it up, leave it until you have finished another piece of work for them.",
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

/** Steps past the next one are named without being read, so a turn waits only for what it needs. */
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
  const steps = stepsFor(row.purpose);
  for (const [at, step] of steps.entries()) {
    const state = await stateOf(context, row, step);
    if (state !== "open") {
      behind.push(`${NAMES[step]} (${state})`);
      continue;
    }
    const how =
      step === "safety"
        ? howToSecure(await safetyItems(context))
        : step === "memory"
          ? howToRemember(await memoryItem(context))
          : HOW[step];
    return noteOf(shownName(person.name), row.purpose, {
      behind,
      next: `${NAMES[step]} (\`${step}\`). ${how}`,
      later: steps
        .slice(at + 1)
        .filter((id) => !row.settled[id])
        .map((id) => NAMES[id]),
    });
  }
  await endRecord(server.db, "done");
  return "";
}
