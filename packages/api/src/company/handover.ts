import type { Database } from "@novogent/db";
import { budgetRule } from "@novogent/db/schema/budget";
import { auditEntry } from "@novogent/db/schema/company";
import { orgMember } from "@novogent/db/schema/organization";
import { MemoryUnavailable } from "@novogent/memory";
import { asc, eq, sql } from "drizzle-orm";

import { memoryOf } from "../memory/runtime";
import { readEnds, type FactEnd } from "../memory/ends";
import { MemoryChangeNotUndoable, recordMemoryWrite, undoMemoryWrite } from "../memory/writes";
import { autonomyValuesSchema, budgetValuesSchema, memberValuesSchema } from "../schemas/company";
import { EntryNotFound, latestOf, NotUndoable } from "./audit";
import { AUTONOMY, readAutonomy, restoreAutonomyIn, writeAutonomyIn } from "./autonomy";
import { budgetDesk, ruleIdOf, scopeOfRule, writeRuleIn } from "./budget";
import type { CompanySource as Context } from "./installations";
import {
  leadsOf,
  MemberNotFound,
  organizationDesk,
  ReportingCycle,
  writeMemberIn,
} from "./organization";
import { entryMoment, recordChange, type Actor } from "@novogent/db/audit";
import { workRule } from "@novogent/db/schema/rules";
import { TEAM_MODEL, teamModel, teamModelValues, writeTeamModelIn } from "./team-models";
import { pausedTeams, TEAM_PAUSE, teamPauseValues, writeTeamPauseIn } from "./team-pause";
import { decisionDesk } from "./decisions";
import { moveRuleBackIn, moveTeamRulesIn, RULE_SUBJECT, ruleDesk } from "./rules";

// Handing a team over (ADR-024, ADR-026): what one lead held moves to another in one change. The
// lines and the budget move in one transaction; the team's memory moves after it, fact by fact,
// since it lives in Honcho. Every record it changes is an entry of its own, a part of the
// hand-over's entry, so the log shows one change and undoing it undoes each part still current.

export const HANDOVER_SUBJECT = "handover";

/** The member hands over nothing: no one reports to it, and it has no team budget, rules or memory. */
export class NothingToHandOver extends Error {
  override name = "NothingToHandOver";
}

const teamRule = (lead: string) => ruleIdOf({ botId: null, team: lead });

/** Whether the team `lead` leads has anything in its memory; false while memory is off. */
async function remembers(context: Context, lead: string): Promise<boolean> {
  const memory = await memoryOf(context);
  if (!memory) return false;
  const holds = await memory.holdsAny({ kind: "team", lead }).catch(() => null);
  return holds ?? false;
}

/**
 * Hands the team `from` leads to `to`: everyone who reports to `from` reports to `to`; `to` takes
 * the place of `from` in the chart (whom it reports to) unless `to` is above `from`; the team's
 * budget, its autonomy and its model move when `to` has none; its working rules and a pause move;
 * and while memory is on, the team's memory moves to `to`'s. `gone`: the lead is a Bot that was deleted.
 */
export async function handOver(
  context: Context,
  actor: Actor,
  input: { from: string; to: string; gone?: boolean },
  now = Date.now(),
) {
  const { db } = context;
  const { from, to } = input;
  const desk = organizationDesk(context);
  if (from === to) throw new ReportingCycle(to);
  if (!input.gone && !(await desk.exists(from))) throw new MemberNotFound(from);
  if (!(await desk.exists(to))) throw new MemberNotFound(to);

  const before = await db.select().from(orgMember);
  const reports = before.filter((row) => row.reportsTo === from && row.id !== to);
  const [rule] = await db
    .select()
    .from(budgetRule)
    .where(eq(budgetRule.id, teamRule(from)));
  const rules = await db.$count(workRule, eq(workRule.team, from));
  if (reports.length === 0 && !rule && rules === 0 && !(await remembers(context, from)))
    throw new NothingToHandOver(from);

  const moved = await db.transaction(
    async (tx) => {
      const rows = await tx.select().from(orgMember);
      const byKey = new Map(rows.map((row) => [row.id, row]));
      const lines = new Map(rows.map((row) => [row.id, row.reportsTo]));
      const at = await entryMoment(tx, now);
      const entry = await recordChange(tx, {
        actor,
        at,
        subject: HANDOVER_SUBJECT,
        subjectId: from,
        before: null,
        after: { from, to },
        undoes: null,
      });
      const part = { now, partOf: entry };
      const values = (key: string, reportsTo: string | null) => ({
        title: byKey.get(key)?.title ?? null,
        reportsTo,
        keeps: byKey.get(key)?.keeps ?? null,
      });
      let changed = 0;
      // `to` takes the seat first, so a lead taken from inside the team leaves it before the
      // others move under it; a lead above `from` keeps its own.
      if (!leadsOf(lines, from).includes(to)) {
        const seat = byKey.get(from)?.reportsTo ?? null;
        if (await writeMemberIn(tx, actor, to, values(to, seat), part)) changed++;
      }
      for (const row of rows)
        if (row.reportsTo === from && row.id !== to)
          if (await writeMemberIn(tx, actor, row.id, values(row.id, to), part)) changed++;
      const [own] = await tx
        .select()
        .from(budgetRule)
        .where(eq(budgetRule.id, teamRule(from)));
      const [theirs] = await tx
        .select()
        .from(budgetRule)
        .where(eq(budgetRule.id, teamRule(to)));
      let budget: "moved" | "kept" | "none" = "none";
      if (own && !theirs) {
        const kept = { limitCents: own.limitCents, warnPercent: own.warnPercent };
        await writeRuleIn(tx, actor, { botId: null, team: to }, kept, part);
        await writeRuleIn(tx, actor, { botId: null, team: from }, null, part);
        budget = "moved";
      } else if (own) budget = "kept";
      const level = (await readAutonomy(tx, { botId: null, team: from })).own;
      if (level) {
        if ((await readAutonomy(tx, { botId: null, team: to })).own === null)
          await writeAutonomyIn(tx, actor, { botId: null, team: to }, level, part);
        await writeAutonomyIn(tx, actor, { botId: null, team: from }, null, part);
      }
      const model = await teamModel(tx, from);
      if (model) {
        if (!(await teamModel(tx, to))) await writeTeamModelIn(tx, actor, to, model, part);
        await writeTeamModelIn(tx, actor, from, null, part);
      }
      const paused = (await pausedTeams(tx)).some(({ team }) => team === from);
      if (paused) {
        await writeTeamPauseIn(tx, actor, to, true, part);
        await writeTeamPauseIn(tx, actor, from, false, part);
      }
      const settled = await moveTeamRulesIn(tx, actor, { from, to }, entry, now);
      return { entry, lines: changed, budget, paused, settled };
    },
    { behavior: "immediate" },
  );
  desk.changedElsewhere();
  if (moved.budget === "moved" || moved.paused) await budgetDesk(context).applyNow();
  ruleDesk(db).settled();
  decisionDesk(context).ruleChanged({ opened: null, settled: moved.settled });

  const memory = await memoryOf(context);
  const facts = memory
    ? await memory.moveTeam(from, to, async (writes) => {
        // Each fact comes as its forget and its save; the last day goes over from one to the other.
        let end: FactEnd | null = null;
        for (const write of writes) {
          if (write.before)
            end =
              (await readEnds(db, write.memory, [write.before.id])).get(write.before.id) ?? null;
          await recordMemoryWrite(db, actor, write, { partOf: moved.entry, end });
        }
      })
    : { moved: 0, left: 0 };
  return {
    lines: moved.lines,
    budget: moved.budget,
    facts: facts.moved,
    factsLeft: facts.left,
    memory: memory ? ("on" as const) : ("off" as const),
  };
}

/** Whether the change `id` names is a hand-over, or the undo of one. */
export async function isHandOver(db: Pick<Database, "select">, id: string): Promise<boolean> {
  const [row] = await db
    .select({ subject: auditEntry.subject })
    .from(auditEntry)
    .where(eq(auditEntry.id, id))
    .limit(1);
  return row?.subject === HANDOVER_SUBJECT;
}

/** The parts of a change, in the order they were written. */
async function partsOf(db: Pick<Database, "select">, entry: string) {
  return db
    .select()
    .from(auditEntry)
    .where(eq(auditEntry.partOf, entry))
    .orderBy(asc(auditEntry.at), asc(sql`${auditEntry}.rowid`));
}

/**
 * Undoes a hand-over, or an undo of one: each part still the latest change of its record goes
 * back, last first, as a part of a new entry; a part changed since stays as it is and is counted.
 * The lines and budgets go back in one transaction; memory facts while memory can be reached.
 */
export async function undoHandOver(
  context: Context,
  actor: Actor,
  id: string,
  now = Date.now(),
): Promise<{ left: number }> {
  const { db } = context;
  const undo = await db.transaction(
    async (tx) => {
      const [entry] = await tx.select().from(auditEntry).where(eq(auditEntry.id, id)).limit(1);
      if (!entry || entry.subject !== HANDOVER_SUBJECT) throw new EntryNotFound(id);
      const latest = await latestOf(tx, [entry]);
      if ([...latest.values()][0] !== entry.id) throw new NotUndoable(id);
      const parts = (await partsOf(tx, entry.id)).reverse();
      const at = await entryMoment(tx, now);
      const undo = await recordChange(tx, {
        actor,
        at,
        subject: HANDOVER_SUBJECT,
        subjectId: entry.subjectId,
        before: entry.after,
        after: entry.before,
        undoes: entry.id,
      });
      let skipped = 0;
      for (const part of parts) {
        if (part.subject === "memory") continue;
        if ((await latestOf(tx, [part])).values().next().value !== part.id) {
          skipped++;
          continue;
        }
        const options = { undoes: part.id, partOf: undo, now };
        if (part.subject === "member") {
          const back = memberValuesSchema.nullable().catch(null).parse(part.before) ?? {
            title: null,
            reportsTo: null,
            keeps: null,
          };
          try {
            await writeMemberIn(tx, actor, part.subjectId, back, options);
          } catch (error) {
            if (!(error instanceof MemberNotFound || error instanceof ReportingCycle)) throw error;
            skipped++;
          }
        } else if (part.subject === "budget") {
          const back = budgetValuesSchema.nullable().catch(null).parse(part.before);
          await writeRuleIn(tx, actor, scopeOfRule(part.subjectId), back, options);
        } else if (part.subject === AUTONOMY) {
          const back = autonomyValuesSchema.catch({ level: null }).parse(part.before);
          await restoreAutonomyIn(tx, actor, part, back.level, { partOf: undo, now });
        } else if (part.subject === TEAM_MODEL) {
          const back = teamModelValues(part.before);
          await writeTeamModelIn(tx, actor, part.subjectId, back, options);
        } else if (part.subject === TEAM_PAUSE) {
          const back = teamPauseValues(part.before);
          await writeTeamPauseIn(tx, actor, part.subjectId, back.paused, options);
        } else if (part.subject === RULE_SUBJECT)
          await moveRuleBackIn(tx, actor, part.subjectId, part.before, options);
      }
      return { undo, skipped, parts };
    },
    { behavior: "immediate" },
  );
  const { parts } = undo;
  organizationDesk(context).changedElsewhere();
  if (parts.some((part) => part.subject === "budget" || part.subject === TEAM_PAUSE))
    await budgetDesk(context).applyNow();
  ruleDesk(db).settled();

  let left = undo.skipped;
  const facts = parts.filter((part) => part.subject === "memory" && part.undoneBy === null);
  const memory = facts.length > 0 ? await memoryOf(context) : null;
  for (const [index, part] of facts.entries()) {
    if (!memory) {
      left += facts.length - index;
      break;
    }
    try {
      await undoMemoryWrite(db, memory, actor, part.id, { partOf: undo.undo });
    } catch (error) {
      if (error instanceof MemoryChangeNotUndoable) left++;
      else if (error instanceof MemoryUnavailable) {
        left += facts.length - index;
        break;
      } else throw error;
    }
  }
  return { left };
}
