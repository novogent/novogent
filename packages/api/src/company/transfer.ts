import { discoverBots } from "./identity";
import type { Database } from "@novogent/db";
import { budgetRule } from "@novogent/db/schema/budget";
import { goal, project } from "@novogent/db/schema/goals";
import { orgMember } from "@novogent/db/schema/organization";
import type { HermesHub } from "@novogent/hermes";
import { and, asc, eq, isNull } from "drizzle-orm";

import { SETTINGS_FILE_KIND, type SettingsFile, type SettingsImport } from "../schemas/transfer";
import { budgetDesk } from "./budget";
import { goalDesk } from "./goals";
import { organizationDesk, ReportingCycle } from "./organization";
import { applyPolicy, changePolicy, readPolicy, type Actor } from "./policy";

// The company's settings as a file (ADR-024): what one Novogent exports, another brings in as the
// importing person's own changes, each in the change log with its undo. Bots travel as their own
// Bot files; people, titles and history stay where they are.

/** Hermes could not list the Bots, so nothing was brought in. */
export class SettingsNeedHermes extends Error {
  override name = "SettingsNeedHermes";
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const BOT_KEY = "bot:";

/** The settings of the company that owns `db`, ready to write to a file. */
export async function exportSettings(db: Database, now = Date.now()): Promise<SettingsFile> {
  const { policy } = await readPolicy(db);
  const goals = await db
    .select()
    .from(goal)
    .where(isNull(goal.archivedAt))
    .orderBy(asc(goal.createdAt), asc(goal.id));
  const projects = await db
    .select()
    .from(project)
    .where(isNull(project.archivedAt))
    .orderBy(asc(project.createdAt), asc(project.id));
  const members = await db.select().from(orgMember).orderBy(asc(orgMember.id));
  const rules = await db.select().from(budgetRule).orderBy(asc(budgetRule.id));
  return {
    kind: SETTINGS_FILE_KIND,
    exportedAt: now,
    policy,
    goals: goals.map((row) => ({
      title: row.title,
      target: row.target,
      unit: row.unit,
      sourceFile: row.sourceFile,
      projects: projects.filter((each) => each.goalId === row.id).map((each) => each.title),
    })),
    bots: members.flatMap((row) =>
      row.id.startsWith(BOT_KEY) && (row.reportsTo?.startsWith(BOT_KEY) || row.keeps)
        ? [
            {
              id: row.id.slice(BOT_KEY.length),
              reportsTo: row.reportsTo?.startsWith(BOT_KEY)
                ? row.reportsTo.slice(BOT_KEY.length)
                : null,
              keeps: row.keeps,
            },
          ]
        : [],
    ),
    budgets: rules.flatMap((rule) =>
      rule.team === null || rule.team.startsWith(BOT_KEY)
        ? [
            {
              botId: rule.botId,
              team: rule.team?.slice(BOT_KEY.length) ?? null,
              limitCents: rule.limitCents,
              warnPercent: rule.warnPercent,
            },
          ]
        : [],
    ),
  };
}

/**
 * Brings a settings file in as `actor`'s changes: the operating policy replaces this one, goals
 * and projects whose title is not here yet are added, each Bot here takes its line and directory
 * entry, and each budget is set. What names a Bot this installation lacks is skipped and listed;
 * a line that would loop here is skipped too. Every change is an entry in the change log.
 */
export async function importSettings(
  db: Database,
  hermes: () => Promise<HermesHub>,
  actor: Actor,
  file: SettingsFile,
  log: (line: string) => void,
): Promise<SettingsImport> {
  const { updatedAt } = await readPolicy(db);
  const [hub, listed] = await hermes()
    .then(async (hub) => [hub, await discoverBots(hub)] as const)
    .catch(() => {
      throw new SettingsNeedHermes();
    });
  const here = new Set(listed.map((row) => row.botId));
  const missing = new Set<string>();
  const known = (id: string) => {
    if (here.has(id)) return true;
    missing.add(id);
    return false;
  };

  const kept = (id: string | null) => (id !== null && known(id) ? id : null);
  const change = await changePolicy(
    db,
    actor,
    {
      ...file.policy,
      reviewBot: kept(file.policy.reviewBot),
    },
    updatedAt?.getTime() ?? null,
  );
  if (change.entry) await applyPolicy(db, hub, change);
  const organization = organizationDesk({ db, hermes });

  const goals = goalDesk(db, hermes, { log });
  const active = await db.select().from(goal).where(isNull(goal.archivedAt));
  let goalsAdded = 0;
  let projectsAdded = 0;
  for (const each of file.goals) {
    let goalId = active.find((row) => same(row.title, each.title))?.id;
    if (!goalId) {
      goalId = await goals.saveGoal(actor, {
        title: each.title,
        target: each.target,
        unit: each.unit,
        sourceFile: each.sourceFile,
      });
      goalsAdded += 1;
    }
    const projects = await db
      .select({ title: project.title })
      .from(project)
      .where(and(eq(project.goalId, goalId), isNull(project.archivedAt)));
    for (const title of each.projects) {
      if (projects.some((row) => same(row.title, title))) continue;
      await goals.saveProject(actor, { goalId, title });
      projects.push({ title });
      projectsAdded += 1;
    }
  }

  let bots = 0;
  for (const each of file.bots) {
    if (!known(each.id)) continue;
    const reportsTo =
      each.reportsTo && known(each.reportsTo) ? `${BOT_KEY}${each.reportsTo}` : null;
    try {
      await organization.set(actor, { key: `${BOT_KEY}${each.id}`, reportsTo, keeps: each.keeps });
      bots += 1;
    } catch (error) {
      if (!(error instanceof ReportingCycle)) throw error;
    }
  }

  const budgets = budgetDesk(db, hermes, { log });
  let budgetsSet = 0;
  for (const rule of file.budgets) {
    if (rule.botId !== null && !known(rule.botId)) continue;
    if (rule.team !== null && !known(rule.team)) continue;
    const scope =
      rule.team !== null
        ? { botId: null, team: `${BOT_KEY}${rule.team}` }
        : { botId: rule.botId, team: null };
    await budgets.setRule(actor, scope, {
      limitCents: rule.limitCents,
      warnPercent: rule.warnPercent,
    });
    budgetsSet += 1;
  }

  return {
    policy: change.entry !== null,
    goals: goalsAdded,
    projects: projectsAdded,
    bots,
    budgets: budgetsSet,
    missingBots: [...missing].sort(),
  };
}
