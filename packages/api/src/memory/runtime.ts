import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { memoryService, memorySpace } from "@novogent/db/schema/memory";
import { company, type HermesHub } from "@novogent/hermes";
import {
  Honcho,
  MemoryService,
  sessionOf,
  type ActiveSession,
  type PlaceSource,
  type SessionSource,
  type TeamPlace,
} from "@novogent/memory";
import { eq } from "drizzle-orm";
import { z } from "zod";

import {
  reportingLines,
  standingLines,
  teamLeads,
  teamsOf,
  teamsUnder,
} from "../company/organization";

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

const hermesSessionSchema = z.object({
  sessions: z.array(
    z
      .object({
        id: z.string(),
        title: z.string().nullish(),
        source: z.string().nullish(),
        last_active: z.number().nullish(),
        message_count: z.number().nullish(),
      })
      .loose(),
  ),
});

/** Sessions with turns since `after` across every Bot but the memory Bot, from Hermes's own lists. */
function sessionsFrom(hermes: () => Promise<HermesHub>, memoryBot: string | null): SessionSource {
  return async (after) => {
    const hub = await hermes();
    const bots = (await hub.listBots()).map((bot) => bot.name).filter((name) => name !== memoryBot);
    const since = after.getTime() / 1000;
    const found: ActiveSession[] = [];
    for (const profile of bots) {
      const { sessions } = await hub.api
        .request("GET", "/api/sessions", {
          profile,
          query: { order: "recent", limit: 100, exclude_sources: "cron" },
          schema: hermesSessionSchema,
        })
        .catch(() => ({ sessions: [] }));
      for (const row of sessions) {
        if (!row.last_active || row.last_active < since) break;
        found.push({
          session: sessionOf(row.id),
          profile,
          title: row.title ?? null,
          lastActive: new Date(row.last_active * 1000),
          messages: row.message_count ?? 0,
        });
      }
    }
    return found.sort((a, b) => b.lastActive.getTime() - a.lastActive.getTime()).slice(0, 200);
  };
}

/** How long the list of Bots a Bot's teams are read against is kept; a recall reads it every turn. */
const BOTS_FRESH_MS = 60_000;
let knownBots: { at: number; bots: Promise<ReadonlySet<string> | null> } | null = null;

/** The Bots Hermes lists, as member keys, read at most once a minute; null when it cannot answer. */
function liveBots(hermes: () => Promise<HermesHub>): Promise<ReadonlySet<string> | null> {
  if (knownBots && Date.now() - knownBots.at < BOTS_FRESH_MS) return knownBots.bots;
  const bots = hermes()
    .then((hub) => hub.listBots())
    .then((rows): ReadonlySet<string> => new Set(rows.map((row) => `bot:${row.name}`)))
    .catch(() => null);
  knownBots = { at: Date.now(), bots };
  return bots;
}

/**
 * Each Bot's place in the organization chart as it stands now (ADR-024's teams): read on every
 * call, so a changed line moves what a Bot reads at its next turn. A line to someone who left reads
 * as no line, as on the chart.
 */
function placesFrom(db: Pick<Database, "select">, hermes: () => Promise<HermesHub>): PlaceSource {
  return async (profile) => {
    const [lines, people, bots] = await Promise.all([
      reportingLines(db),
      db.select({ id: user.id, name: user.name }).from(user),
      liveBots(hermes),
    ]);
    const names = new Map(people.map((person) => [`person:${person.id}`, person.name]));
    const standing = standingLines(lines, new Set(names.keys()), bots);
    const leads = teamLeads(standing);
    const key = `bot:${profile}`;
    const named = (lead: string): TeamPlace => ({
      lead,
      name: lead.startsWith("bot:") ? `@${lead.slice(4)}` : (names.get(lead) ?? "someone"),
    });
    return {
      teams: teamsOf(standing, key, leads).map(named),
      below: teamsUnder(standing, key, leads).map(named),
    };
  };
}

const services = new Map<string, MemoryService>();

/**
 * The memory service while memory is on, else null. One service per connection, so the sessions it
 * already made in Honcho are remembered across calls.
 */
export async function memoryOf(context: {
  db: Pick<Database, "select">;
  hermes: () => Promise<HermesHub>;
}): Promise<MemoryService | null> {
  const [row, spaces] = await Promise.all([
    readMemoryRow(context.db),
    readMemorySpaces(context.db),
  ]);
  if (!row?.enabled) return null;
  const own = ownSpaces(spaces);
  if (!own) return null;
  const linked = spaces.filter((space) => space.kind === "linked");
  const signature = JSON.stringify([
    row.url,
    row.memoryBot,
    row.recallTokens,
    row.teamLearning,
    spaces.map((space) => [space.id, space.kind, space.workspace, space.key, space.label]),
  ]);
  const known = services.get(signature);
  if (known) return known;
  services.clear();
  const address = (key: string) => ({ url: row.url, key });
  const service = new MemoryService(
    {
      company: new Honcho(address(own.company.key), own.company.workspace),
      private: new Honcho(address(own.private.key), own.private.workspace),
      linked: linked.map((space) => ({
        id: space.id,
        label: space.label ?? space.workspace,
        honcho: new Honcho(address(space.key), space.workspace),
      })),
    },
    {
      memoryBot: row.memoryBot,
      recallTokens: row.recallTokens,
      teamLearning: row.teamLearning,
    },
    sessionsFrom(context.hermes, row.memoryBot),
    placesFrom(context.db, context.hermes),
  );
  services.set(signature, service);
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
