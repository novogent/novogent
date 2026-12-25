import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { teamPause } from "@novogent/db/schema/team-settings";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";

// A team an owner paused. Its Bots are the ones under its lead in the chart as it stands, and each
// is stopped like at a budget's limit, which `BudgetDesk` does and undoes from these records.

/** The audit subject of a team's pause; the record is the member who leads the team. */
export const TEAM_PAUSE = "teamPause";

const RULE = "pause:";
/** What a stop of the team's pause names in place of a budget. */
export const pauseRule = (team: string) => `${RULE}${team}`;
/** The team whose pause a stop names; null for a stop of anything else. */
export const pausedTeamOf = (ruleId: string) =>
  ruleId.startsWith(RULE) ? ruleId.slice(RULE.length) : null;

export const teamPauseValues = (value: unknown) =>
  z.object({ paused: z.boolean() }).catch({ paused: false }).parse(value);

export const pausedTeams = (db: Pick<Database, "select">) =>
  db.select().from(teamPause).orderBy(asc(teamPause.pausedAt));

/** Pauses a team or ends its pause, with the audit entry; false when it already stood so. */
export async function writeTeamPauseIn(
  tx: Tx,
  actor: Actor,
  team: string,
  paused: boolean,
  {
    undoes = null,
    partOf = null,
    now,
  }: { undoes?: string | null; partOf?: string | null; now?: number } = {},
): Promise<boolean> {
  const [row] = await tx.select().from(teamPause).where(eq(teamPause.team, team)).limit(1);
  if (!!row === paused) return false;
  const at = await entryMoment(tx, now);
  if (paused)
    await tx.insert(teamPause).values({
      team,
      pausedBy: actor.kind === "person" ? actor.id : null,
      pausedAt: at,
    });
  else await tx.delete(teamPause).where(eq(teamPause.team, team));
  await recordChange(tx, {
    actor,
    at,
    subject: TEAM_PAUSE,
    subjectId: team,
    before: { paused: !paused },
    after: { paused },
    undoes,
    partOf,
  });
  return true;
}
