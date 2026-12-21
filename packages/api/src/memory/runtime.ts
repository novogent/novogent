import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { memoryService, memorySpace } from "@novogent/db/schema/memory";
import { company, type HermesHub } from "@novogent/hermes";
import {
  Honcho,
  MemoryService,
  sessionOf,
  type ActiveSession,
  type MemoryRef,
  type PlaceSource,
  type SessionSource,
  type TeamPlace,
} from "@novogent/memory";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { freshBots } from "../bot-record";
import type { Context } from "../context";
import { bindingOf, profileName } from "../company/identity";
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

/** Prevent an explicit Bot or team key from opening a memory outside this company. */
export async function verifyMemoryTarget(hermes: Context["hermes"], ref: MemoryRef): Promise<void> {
  const id =
    ref.kind === "bot"
      ? ref.profile
      : ref.kind === "team" && ref.lead.startsWith("bot:")
        ? ref.lead.slice(4)
        : null;
  if (id) bindingOf(await hermes(id), id);
}

/** Hermes session IDs can repeat across Bots. Review and sync must qualify them identically. */
export const botSession = (botId: string, sessionId: string) => `${botId}:${sessionId}`;

/** Sessions with turns since `after` across every Bot but the memory Bot, from Hermes's own lists. */
function sessionsFrom(hermes: () => Promise<HermesHub>, memoryBot: string | null): SessionSource {
  return async (after) => {
    const hub = await hermes();
    const bots = await freshBots(hub);
    const since = after.getTime() / 1000;
    const found: ActiveSession[] = [];
    for (const bot of bots) {
      if (bot.id === memoryBot) continue;
      const { sessions } = await hub.api
        .request("GET", "/api/sessions", {
          profile: profileName(hub, bot.id),
          query: { order: "recent", limit: 100, exclude_sources: "cron" },
          schema: hermesSessionSchema,
        })
        .catch(() => ({ sessions: [] }));
      for (const row of sessions) {
        if (!row.last_active || row.last_active < since) break;
        found.push({
          session: sessionOf(botSession(bot.id, row.id)),
          profile: bot.id,
          title: row.title ?? null,
          lastActive: new Date(row.last_active * 1000),
          messages: row.message_count ?? 0,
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
function placesFrom(db: Pick<Database, "select">, hermes: () => Promise<HermesHub>): PlaceSource {
  return async (botId) => {
    const [lines, people, bots] = await Promise.all([
      reportingLines(db),
      db.select({ id: user.id, name: user.name }).from(user),
      hermes().then((hub) => freshBots(hub)),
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
  const known = services.get(context.db);
  if (known?.signature === signature) return known.service;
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
  services.set(context.db, { signature, service });
  return service;
}

/** Tells the provider in every Bot which Bot is the memory Bot (`novogent/memory.json`). */
export async function writeMemoryFile(hub: HermesHub, memoryBot: string | null): Promise<void> {
  await company.writeCompanyFile(
    hub,
    "memory.json",
    `${JSON.stringify({ memory_bot: memoryBot ? profileName(hub, memoryBot) : null })}\n`,
  );
}
