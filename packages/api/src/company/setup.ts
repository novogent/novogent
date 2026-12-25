import { discoverBots } from "./identity";
import type { Database } from "@novogent/db";
import { goal } from "@novogent/db/schema/goals";
import { orgMember } from "@novogent/db/schema/organization";
import { setup, type HermesHub } from "@novogent/hermes";

import { primaryProfile } from "../bot-record";
import { sendToChat } from "../live/submit";
import type { WorkspacePurpose } from "../schemas/setup";
import { startRecord } from "./onboarding-record";
import { savedRoster } from "./bindings";
import { conversationFor } from "./conversations";
import { companyHomes, type CompanySource } from "./installations";
import { readPolicy } from "./policy";

/** What says whether a company has anything set up beyond its main Bot. */
export interface CompanyFacts {
  bots: number;
  /** Conversations people had with the main Bot; null when Hermes could not count them. */
  mainChats: number | null;
  goals: number;
  members: number;
  policySaved: boolean;
}

/**
 * Whether the main Bot leads the company's setup: it is the only Bot, nobody has talked with it,
 * and the company has no goal, place in its organization or policy of its own. A company made
 * from a template, a settings file or an imported Bot has one of these, so it is never asked.
 */
export function isNewCompany(facts: CompanyFacts): boolean {
  return (
    facts.bots === 1 &&
    facts.mainChats === 0 &&
    facts.goals === 0 &&
    facts.members === 0 &&
    !facts.policySaved
  );
}

const firstQuestion: Record<WorkspacePurpose, string> = {
  personal:
    "Ask which daily task to help with first. A plan they want later starts from the personal template; a single assistant and no schedule or targets may be enough.",
  study:
    "Ask what they are learning or researching right now. A plan they want later starts from the study template.",
  freelance:
    "Ask which piece of their current work is due next. A plan they want later starts from the freelance template.",
  company:
    "Ask what the team does and what takes most of its time this week. A plan they want later starts from the closest business template or from scratch.",
  custom:
    "Ask what they would like help with first. Let them describe it in their own words, without assuming a business.",
};

/** The turn that starts the setup, in English for the Bot; it writes to the owner in `language`. */
export function setupPrompt(owner: string, language: string, purpose: WorkspacePurpose): string {
  const name = new Intl.DisplayNames(["en"], { type: "language" }).of(language) ?? language;
  return [
    `${owner}, the owner, has just installed Novogent and finished its welcome. You are the main Bot, who takes the work nobody keeps yet, and nothing beyond you is set up yet.`,
    "Read references/company.md of your guide (skill_view, name novogent:guide) and what exists.",
    "Greet the owner in one sentence, ask one short question and end your turn.",
    firstQuestion[purpose],
    "The app shows three ways to start under your message, so list no examples. Say nothing of settings, memory or the installation: the first thing they get from you is a finished piece of work.",
    "Do not apply a plan until they agree.",
    `Write to them in ${name}.`,
  ].join(" ");
}

// One start per company while the server runs: a second welcome finishing at the same moment
// waits for the first, and a start that happened is never repeated before Hermes counts its chat.
const starts = new WeakMap<Database, Promise<boolean>>();

/**
 * Hands a new company's setup to its main Bot: a turn in the owner's chat with no message of the
 * owner's shown, so the Bot's questions open the chat. No person started that turn, so it reads
 * what any member may and changes nothing of the owner's; the owner's answer starts the turn that
 * does. Resolves false and sends nothing when the company is not new.
 */
export function beginSetup(
  source: CompanySource,
  owner: { id: string; name: string },
  language: string,
  purpose: WorkspacePurpose,
): Promise<boolean> {
  const { db } = source;
  const running = starts.get(db);
  if (running) return running;
  const start = startIfNew(source, owner, language, purpose);
  starts.set(db, start);
  void start.then(
    (started) => {
      if (!started) starts.delete(db);
    },
    () => {
      starts.delete(db);
    },
  );
  return start;
}

/**
 * The company's facts with its main Bot's id, from Hermes and the company's records; `goals` and
 * `members` count to one at most. Null when Hermes lists no Bot.
 */
export async function readCompanyFacts(
  db: Database,
  hub: HermesHub,
): Promise<(CompanyFacts & { main: string }) | null> {
  const [listed, counts, goals, members, policy] = await Promise.all([
    discoverBots(hub),
    setup.conversationCounts(hub).catch(() => null),
    db.select({ id: goal.id }).from(goal).limit(1),
    db.select({ id: orgMember.id }).from(orgMember).limit(1),
    readPolicy(db),
  ]);
  const main = primaryProfile(listed);
  if (!main) return null;
  let bots = listed.length;
  for (const home of await companyHomes(db)) {
    if (home.primary) continue;
    const known = await savedRoster(db, home.id);
    if (!known) return null;
    bots += known.bots.length;
  }
  return {
    main: main.botId,
    bots,
    mainChats: counts ? (counts.byBot[main.profile.name] ?? 0) : null,
    goals: goals.length,
    members: members.length,
    policySaved: policy.updatedAt !== null,
  };
}

async function startIfNew(
  source: CompanySource,
  owner: { id: string; name: string },
  language: string,
  purpose: WorkspacePurpose,
): Promise<boolean> {
  const hub = await source.hermes();
  const facts = await readCompanyFacts(source.db, hub);
  if (!facts || !isNewCompany(facts)) return false;
  // The owner's first answer already needs the note on where the setup stands.
  await startRecord(source.db, owner.id, { botId: facts.main, purpose });
  const topic = await conversationFor(source, facts.main, owner.id, null);
  await sendToChat(hub, { botId: facts.main, topic }, setupPrompt(owner.name, language, purpose), {
    hidden: true,
  });
  return true;
}
