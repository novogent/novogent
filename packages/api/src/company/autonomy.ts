import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { autonomy } from "@novogent/db/schema/autonomy";
import { eq } from "drizzle-orm";

import {
  AUTONOMY_LEVELS,
  type Autonomy,
  type AutonomyLevel,
  type AutonomyScope,
} from "../schemas/autonomy";
import { ruleIdOf, scopeOfRule } from "./budget";
import { reportingLines, teamsOf } from "./organization";
import { ApprovalsNeedAPerson } from "./policy";

// How far Bots decide alone (ADR-004). The operating policy says it for everyone; a level narrows or
// widens it for the company, a team or one Bot, and the nearest one holds.

type Reader = Pick<Database, "select">;
interface WriteOptions {
  undoes?: string | null;
  partOf?: string | null;
  now?: number;
}

const COMPANY: AutonomyScope = { botId: null, team: null };
const reach = (level: AutonomyLevel) => AUTONOMY_LEVELS.indexOf(level);

/** The audit subject of a level; the record is whose level it is, as a budget names it. */
export const AUTONOMY = "autonomy";

/** What is set for the scope and what holds there without it. */
export async function readAutonomy(db: Reader, scope: AutonomyScope): Promise<Autonomy> {
  const rows = await db.select().from(autonomy);
  const set = new Map(rows.map((row) => [row.id, row.level]));
  const id = ruleIdOf(scope);
  const own = set.get(id) ?? null;
  const member = scope.botId === null ? scope.team : `bot:${scope.botId}`;
  if (member === null) return { own, inherited: "standard" };
  const teams = teamsOf(await reportingLines(db), member).map((team) => `team:${team}`);
  const above = [...teams.filter((team) => team !== id), ruleIdOf(COMPANY)];
  const nearest = above.map((each) => set.get(each)).find((level) => level !== undefined);
  return { own, inherited: nearest ?? "standard" };
}

/** The level a Bot works at. */
export async function autonomyOf(db: Reader, botId: string): Promise<AutonomyLevel> {
  const { own, inherited } = await readAutonomy(db, { botId, team: null });
  return own ?? inherited;
}

/** Writes a level, or takes it away, with its audit entry inside the caller's transaction. */
export async function writeAutonomyIn(
  tx: Tx,
  actor: Actor,
  scope: AutonomyScope,
  level: AutonomyLevel | null,
  { undoes = null, partOf = null, now }: WriteOptions = {},
): Promise<void> {
  const { own, inherited } = await readAutonomy(tx, scope);
  if (own === level) return;
  // A Bot moves a team's level only with the team, which a person's hand-over does.
  if (actor.kind === "bot" && !partOf && reach(level ?? inherited) > reach(own ?? inherited))
    throw new ApprovalsNeedAPerson();
  const id = ruleIdOf(scope);
  const at = await entryMoment(tx, now);
  if (level === null) await tx.delete(autonomy).where(eq(autonomy.id, id));
  else
    await tx
      .insert(autonomy)
      .values({ id, level, updatedAt: at })
      .onConflictDoUpdate({ target: autonomy.id, set: { level, updatedAt: at } });
  await recordChange(tx, {
    actor,
    at,
    subject: AUTONOMY,
    subjectId: id,
    before: { level: own },
    after: { level },
    undoes,
    partOf,
  });
}

export const setAutonomy = (
  db: Database,
  actor: Actor,
  scope: AutonomyScope,
  level: AutonomyLevel | null,
): Promise<void> =>
  db.transaction((tx) => writeAutonomyIn(tx, actor, scope, level), { behavior: "immediate" });

/** Puts back what an entry replaced, as a change of its own that names it. */
export const restoreAutonomyIn = (
  tx: Tx,
  actor: Actor,
  entry: { id: string; subjectId: string },
  level: AutonomyLevel | null,
  options: Omit<WriteOptions, "undoes"> = {},
): Promise<void> =>
  writeAutonomyIn(tx, actor, scopeOfRule(entry.subjectId), level, { ...options, undoes: entry.id });

/** What a Bot is told of its level. The policy it reads each session already says the usual one. */
export const AUTONOMY_NOTE: Record<AutonomyLevel, string | null> = {
  guided:
    "How far you decide alone: you work guided, which narrows the operating policy. What can be undone inside your own work you do without asking. What other people or Bots will notice you first put to the Bot you report to, with `ask_teammate`, and it settles it at once; with no Bot above you, use `escalate`. Spend no money without a person. A message to someone outside waits as a draft until a person sends it. Go on with everything else meanwhile.",
  standard: null,
  independent:
    "How far you decide alone: an owner has you work independently, which widens the operating policy. Whatever can be undone you decide and do yourself, also on a topic of the closed list, and record it with `record_decision`. Only these still go to a person: money above the limit or that recurs, a signature or a statement that binds, what could lock or close an account, and what cannot be taken back. Ask nobody about anything else, and settle what other Bots bring you the same way.",
};
