import { discoverBots } from "./identity";
import type { Database } from "@novogent/db";
import { goal } from "@novogent/db/schema/goals";
import { orgMember } from "@novogent/db/schema/organization";
import { setup, type Author, type HermesHub } from "@novogent/hermes";

import { primaryProfile } from "../bot-record";
import { sendToBotChat } from "../live/submit";
import { savedRoster } from "./bindings";
import { companyHomes } from "./installations";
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

/** The turn that starts the setup, in English for the Bot; it writes to the owner in `language`. */
export function setupPrompt(owner: string, language: string): string {
  const name = new Intl.DisplayNames(["en"], { type: "language" }).of(language) ?? language;
  return [
    `${owner}, the owner, has just installed Novogent and finished its welcome. You are the main Bot, who takes the work nobody keeps yet, and nothing beyond you is set up yet.`,
    "Read references/company.md of your guide (skill_view, name novogent:guide) and set up the company with them as it says: read what exists, then send your first message, a short hello with your questions.",
    `Write to them in ${name}.`,
  ].join(" ");
}

// One start per company while the server runs: a second welcome finishing at the same moment
// waits for the first, and a start that happened is never repeated before Hermes counts its chat.
const starts = new WeakMap<Database, Promise<boolean>>();

/**
 * Hands a new company's setup to its main Bot: a turn in its Bot Chat with no message of the
 * owner's shown, so the Bot's questions open the chat. No person started that turn, so it reads
 * what any member may and changes nothing of the owner's; the owner's answer starts the turn that
 * does. Resolves false and sends nothing when the company is not new.
 */
export function beginSetup(
  db: Database,
  hub: HermesHub,
  owner: Author,
  language: string,
): Promise<boolean> {
  const running = starts.get(db);
  if (running) return running;
  const start = startIfNew(db, hub, owner, language);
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
  db: Database,
  hub: HermesHub,
  owner: Author,
  language: string,
): Promise<boolean> {
  const facts = await readCompanyFacts(db, hub);
  if (!facts || !isNewCompany(facts)) return false;
  await sendToBotChat(hub, facts.main, setupPrompt(owner.name, language), { hidden: true });
  return true;
}
