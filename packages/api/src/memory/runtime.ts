import { severalPeople } from "@novogent/auth/bot-access";
import type { Database } from "@novogent/db";
import { openAccount } from "@novogent/auth/people";
import { user } from "@novogent/db/schema/auth";
import { memoryService, memorySpace } from "@novogent/db/schema/memory";
import { company, type HermesHub } from "@novogent/hermes";
import {
  Honcho,
  HonchoPulse,
  MemoryService,
  sessionOf,
  type ActiveSession,
  type MemoryRef,
  type PlaceSource,
  type SessionSource,
  type TeamPlace,
} from "@novogent/memory";
import { eq } from "drizzle-orm";

import { companyDirectory, directoryParts, type CompanySource } from "../company/installations";
import { runMemoryAction } from "../company/ability-dispatch";
import { locateProfile } from "../company/profile-dispatch";
import {
  reportingLines,
  standingLines,
  teamLeads,
  teamsOf,
  teamsUnder,
} from "../company/organization";
import type { Context } from "../context";
import { endedFrom } from "./ends";
import { refuseBotWrite } from "./writes";

// The installation's memory while the server runs (ADR-026): the connection row, the service built
// from it, and what the provider reads from the Hermes root. Every caller asks `memoryOf`, so a
// change to the row reaches the next call.

export const MEMORY_ROW = "memory";
export const COMPANY_SPACE = "company";
export const PRIVATE_SPACE = "private";

export type MemoryRow = typeof memoryService.$inferSelect;
export type MemorySpaceRow = typeof memorySpace.$inferSelect;

export async function readMemoryRow(db: Pick<Database, "select">): Promise<MemoryRow | null> {
  const [row] = await db
    .select()
    .from(memoryService)
    .where(eq(memoryService.id, MEMORY_ROW))
    .limit(1);
  return row ?? null;
}

export async function readMemorySpaces(db: Pick<Database, "select">): Promise<MemorySpaceRow[]> {
  return db.select().from(memorySpace).where(eq(memorySpace.serviceId, MEMORY_ROW));
}

/** The company and private spaces, when both are configured. */
export function ownSpaces(rows: MemorySpaceRow[]): {
  company: MemorySpaceRow;
  private: MemorySpaceRow;
} | null {
  const company = rows.find((row) => row.kind === "company");
  const priv = rows.find((row) => row.kind === "private");
  return company && priv ? { company, private: priv } : null;
}

/** Prevent an explicit Bot or team key from opening a memory outside this company. */
export async function verifyMemoryTarget(source: CompanySource, ref: MemoryRef): Promise<void> {
  const id =
    ref.kind === "bot"
      ? ref.profile
      : ref.kind === "team" && ref.lead.startsWith("bot:")
        ? ref.lead.slice(4)
        : null;
  if (id) await locateProfile(source, id);
}

/** Hermes session IDs can repeat across Bots. Review and sync must qualify them identically. */
export const botSession = (botId: string, sessionId: string) => `${botId}:${sessionId}`;

/**
 * What Hermes calls a session that no messaging app brought; the app's own name is any other. Hermes
 * writes `import`, `recovered` and `unknown` when it has no source, so those may be an app's too.
 */
const OWN_SOURCES: ReadonlySet<string> = new Set([
  "",
  "local",
  "cli",
  "tui",
  "gui",
  "desktop",
  "codex",
  "acp",
  "oneshot",
  "tool",
  "gateway",
  "kanban",
  "cron",
  "subagent",
  "bot_room",
  "a2a",
  "api_server",
  "webhook",
  "msgraph_webhook",
]);

/** Whether a messaging app brought the session, whose writers have no account here. */
export const fromMessagingApp = (source: string | null | undefined): boolean =>
  !OWN_SOURCES.has((source ?? "").trim().toLowerCase());

/** Sessions with turns since `after` across every Bot but the memory Bot, from Hermes's own lists. */
function sessionsFrom(source: CompanySource, memoryBot: string | null): SessionSource {
  return async (after) => {
    const bots = (await directoryParts(source))
      .filter((part) => part.current)
      .flatMap((part) => part.bots);
    const since = after.getTime() / 1000;
    const found: ActiveSession[] = [];
    for (const bot of bots) {
      if (bot.id === memoryBot) continue;
      const result = await runMemoryAction(source, bot.id, { op: "sessions" }).catch(() => null);
      if (result?.op !== "sessions") continue;
      for (const row of result.sessions) {
        if (!row.last_active || row.last_active < since) break;
        found.push({
          session: sessionOf(botSession(bot.id, row.id)),
          profile: bot.id,
          title: row.title ?? null,
          lastActive: new Date(row.last_active * 1000),
          messages: row.message_count ?? 0,
          guest: fromMessagingApp(row.source),
        });
      }
    }
    return found.sort((a, b) => b.lastActive.getTime() - a.lastActive.getTime()).slice(0, 200);
  };
}

/**
 * Each Bot's place in the organization chart as it stands now (ADR-024's teams): read on every
 * call, so a changed line moves what a Bot reads at its next turn. A line to someone who left reads
 * as no line, as on the chart.
 */
function placesFrom(source: CompanySource): PlaceSource {
  const { db } = source;
  return async (botId) => {
    const [lines, people, bots] = await Promise.all([
      reportingLines(db),
      db.select({ id: user.id, name: user.name }).from(user).where(openAccount),
      companyDirectory(source).then(({ bots }) => bots),
    ]);
    const names = new Map(people.map((person) => [`person:${person.id}`, person.name]));
    const botNames = new Map(bots.map((bot) => [`bot:${bot.id}`, bot.name]));
    const key = `bot:${botId}`;
    if (!botNames.has(key)) return { teams: [], below: [] };
    const standing = standingLines(lines, new Set(names.keys()), new Set(botNames.keys()));
    const leads = teamLeads(standing);
    const named = (lead: string): TeamPlace => ({
      lead,
      name: botNames.has(lead) ? `@${botNames.get(lead)}` : (names.get(lead) ?? "someone"),
    });
    return {
      teams: teamsOf(standing, key, leads).map(named),
      below: teamsUnder(standing, key, leads).map(named),
    };
  };
}

const services = new WeakMap<
  Pick<Database, "select">,
  { signature: string; service: MemoryService }
>();

const pulses = new WeakMap<Pick<Database, "select">, { url: string; pulse: HonchoPulse }>();

/** What every call to the Honcho at `url` said of it, whichever service made the call. */
function pulseOf(db: Pick<Database, "select">, url: string): HonchoPulse {
  const known = pulses.get(db);
  if (known?.url === url) return known.pulse;
  const pulse = new HonchoPulse();
  pulses.set(db, { url, pulse });
  return pulse;
}

/** A page waits this long to learn whether a Honcho that was silent answers again. */
const LOOK_MS = 3_000;

/** When memory stopped answering, or null; one that was silent is asked again first. */
export async function memorySilentSince(
  db: Pick<Database, "select">,
  row: MemoryRow,
  spaces: MemorySpaceRow[],
): Promise<number | null> {
  const own = ownSpaces(spaces);
  const pulse = pulseOf(db, row.url);
  if (!row.enabled || !own || pulse.silentSince === null) return null;
  await askAgain(db, row, own.private);
  return pulse.silentSince;
}

/** Whether the Honcho of the private space answers a small question now. */
const askAgain = (
  db: Pick<Database, "select">,
  row: MemoryRow,
  space: MemorySpaceRow,
): Promise<boolean> =>
  new Honcho({ url: row.url, key: space.key }, space.workspace, {
    timeoutMs: LOOK_MS,
    pulse: pulseOf(db, row.url),
  })
    .check()
    .then(
      () => true,
      () => false,
    );

/** Whether memory answers now. Memory that is off is not silent, so it counts as answering. */
export async function memoryAnswers(db: Pick<Database, "select">): Promise<boolean> {
  const [row, spaces] = await Promise.all([readMemoryRow(db), readMemorySpaces(db)]);
  const own = ownSpaces(spaces);
  return !row?.enabled || !own || askAgain(db, row, own.private);
}

/**
 * The service for a Bot that runs a person's own actions once several people have accounts. Those
 * writes name no session, so they would pass what the memory tools refuse from the same turn.
 */
class BotMemory extends MemoryService {
  override async save(...[ref, fact, session]: Parameters<MemoryService["save"]>) {
    if (!session) refuseBotWrite(ref);
    return super.save(ref, fact, session);
  }

  override async update(...[profile, session, id, fact]: Parameters<MemoryService["update"]>) {
    await this.refuseFact(profile, id);
    return super.update(profile, session, id, fact);
  }

  override async forget(...[profile, session, id]: Parameters<MemoryService["forget"]>) {
    await this.refuseFact(profile, id);
    return super.forget(profile, session, id);
  }

  override async redate(...[id]: Parameters<MemoryService["redate"]>) {
    await this.refuseFact(null, id);
    return super.redate(id);
  }

  private async refuseFact(profile: string | null, id: string): Promise<void> {
    const found = profile === null ? await this.factMemory(id) : null;
    if (found) refuseBotWrite(found.ref);
  }
}

/**
 * The memory service while memory is on, else null. One service per connection, so the sessions it
 * already made in Honcho are remembered across calls.
 */
export async function memoryOf(
  context: CompanySource & Pick<Context, "bot">,
): Promise<MemoryService | null> {
  const [row, spaces, several] = await Promise.all([
    readMemoryRow(context.db),
    readMemorySpaces(context.db),
    severalPeople(context.db),
  ]);
  if (!row?.enabled) return null;
  const own = ownSpaces(spaces);
  if (!own) return null;
  const linked = spaces.filter((space) => space.kind === "linked");
  const Service = context.bot && several ? BotMemory : MemoryService;
  const signature = JSON.stringify([
    row.url,
    row.memoryBot,
    row.recallTokens,
    row.teamLearning,
    several,
    spaces.map((space) => [space.id, space.kind, space.workspace, space.key, space.label]),
  ]);
  const known = services.get(context.db);
  if (Service === MemoryService && known?.signature === signature) return known.service;
  const pulse = pulseOf(context.db, row.url);
  const honcho = (space: MemorySpaceRow, heard?: HonchoPulse) =>
    new Honcho({ url: row.url, key: space.key }, space.workspace, heard ? { pulse: heard } : {});
  const service = new Service(
    {
      company: honcho(own.company, pulse),
      private: honcho(own.private, pulse),
      // Another computer may take its key back, which says nothing of this one's memory.
      linked: linked.map((space) => ({
        id: space.id,
        label: space.label ?? space.workspace,
        honcho: honcho(space),
      })),
    },
    {
      memoryBot: row.memoryBot,
      recallTokens: row.recallTokens,
      teamLearning: row.teamLearning,
      several,
    },
    sessionsFrom(context, row.memoryBot),
    placesFrom(context),
    endedFrom(context.db),
  );
  if (Service === MemoryService) services.set(context.db, { signature, service });
  return service;
}

/** Tells the provider in every Bot which Bot is the memory Bot (`novogent/memory.json`). */
export async function writeMemoryFile(hub: HermesHub, memoryBot: string | null): Promise<void> {
  await company.writeCompanyFile(
    hub,
    "memory.json",
    `${JSON.stringify({ memory_bot: memoryBot })}\n`,
  );
}
