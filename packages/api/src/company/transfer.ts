import type { Database } from "@novogent/db";
import { budgetRule } from "@novogent/db/schema/budget";
import { goal, project } from "@novogent/db/schema/goals";
import { botBinding } from "@novogent/db/schema/installations";
import { orgMember } from "@novogent/db/schema/organization";
import { and, asc, eq, isNull } from "drizzle-orm";

import { profileNameSchema } from "../schemas/bots";
import {
  SETTINGS_FILE_KIND,
  type SettingsChoices,
  type SettingsFile,
  type SettingsImport,
  type SettingsMapping,
} from "../schemas/transfer";
import { budgetDesk } from "./budget";
import { publishCompany } from "./delivery";
import { goalDesk } from "./goals";
import { companyBots, type CompanySource } from "./installations";
import { organizationDesk, ReportingCycle, reportingLines } from "./organization";
import { type Actor } from "@novogent/db/audit";
import { changePolicy, readPolicy } from "./policy";

// The company's settings as a file (ADR-024): what one Novogent exports, another brings in as the
// importing person's own changes, each in the change log with its undo. Bots travel as their own
// Bot files; people, titles and history stay where they are.

/** Hermes could not list the Bots, so nothing was brought in. */
export class SettingsNeedHermes extends Error {
  override name = "SettingsNeedHermes";
}

export class SettingsNeedMapping extends Error {
  override name = "SettingsNeedMapping";
  constructor(readonly choices: SettingsChoices) {
    super();
  }
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const BOT_KEY = "bot:";

function references(file: SettingsFile) {
  const ids = new Set<string>();
  if (file.policy.reviewBot) ids.add(file.policy.reviewBot);
  for (const { id, reportsTo } of file.bots) {
    ids.add(id);
    if (reportsTo) ids.add(reportsTo);
  }
  for (const { botId, team } of file.budgets) {
    if (botId) ids.add(botId);
    if (team) ids.add(team);
  }
  return ids;
}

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
  const file: SettingsFile = {
    kind: SETTINGS_FILE_KIND,
    exportedAt: now,
    labels: {},
    policy,
    goals: goals.map((row) => ({
      title: row.title,
      target: row.target,
      unit: row.unit,
      sourceFile: row.sourceFile,
      kind: row.kind,
      targetTo: row.targetTo,
      dueDay: row.dueDay,
      rhythm: row.rhythm,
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
  const ids = references(file);
  const labels = await db
    .select({ id: botBinding.botId, label: botBinding.profile })
    .from(botBinding)
    .where(isNull(botBinding.retiredAt));
  for (const { id, label } of labels)
    if (ids.has(id) && profileNameSchema.safeParse(label).success) file.labels[id] = label;
  return file;
}

/** Recheck the live directory on every submission, including after the owner has chosen. */
async function destinations(source: CompanySource, file: SettingsFile, mapping: SettingsMapping) {
  const listed = await companyBots(source).catch(() => {
    throw new SettingsNeedHermes();
  });
  const available = new Set(listed.map(({ id }) => id));
  if (available.size !== listed.length) throw new SettingsNeedHermes();
  const targets = new Map<string, string>();
  const missing = new Set<string>();
  for (const id of references(file)) {
    if (available.delete(id)) targets.set(id, id);
    else missing.add(id);
  }
  const refused = () =>
    new SettingsNeedMapping({
      sources: [...missing].map((id) => ({ id, label: file.labels[id] ?? null })),
      targets: [...available],
    });
  if (mapping.length !== missing.size) throw refused();
  const taken = new Set<string>();
  for (const { source: id, target } of mapping) {
    if (!missing.has(id) || targets.has(id) || !available.has(target) || taken.has(target))
      throw refused();
    targets.set(id, target);
    taken.add(target);
  }
  return (id: string) => {
    const target = targets.get(id);
    if (!target) throw refused();
    return target;
  };
}

/** Check the resulting chart before any change, then apply leads before their reports. */
async function memberChanges(db: Database, file: SettingsFile, resolve: (id: string) => string) {
  const lines = await reportingLines(db);
  const members = file.bots.map(({ id, reportsTo, keeps }) => ({
    key: `${BOT_KEY}${resolve(id)}`,
    reportsTo: reportsTo === null ? null : `${BOT_KEY}${resolve(reportsTo)}`,
    keeps,
  }));
  for (const { key, reportsTo } of members) lines.set(key, reportsTo);
  const depth = new Map<string, number>();
  for (const { key } of members) {
    const path = new Set<string>();
    for (let next: string | null = key; next !== null; next = lines.get(next) ?? null) {
      if (path.has(next)) throw new ReportingCycle(key);
      path.add(next);
    }
    depth.set(key, path.size);
  }
  return members.sort((a, b) => (depth.get(a.key) ?? 0) - (depth.get(b.key) ?? 0));
}

/**
 * Brings a settings file in as `actor`'s changes: the operating policy replaces this one, goals
 * and projects whose title is not here yet are added, each Bot here takes its line and directory
 * entry, and each budget is set. Every change is an entry in the change log.
 */
export async function importSettings(
  source: CompanySource,
  actor: Actor,
  file: SettingsFile,
  log: (line: string) => void,
  mapping: SettingsMapping = [],
): Promise<SettingsImport> {
  const { db } = source;
  const resolve = await destinations(source, file, mapping);
  const members = await memberChanges(db, file, resolve);
  const { updatedAt } = await readPolicy(db);
  const change = await changePolicy(
    db,
    actor,
    {
      ...file.policy,
      reviewBot: file.policy.reviewBot === null ? null : resolve(file.policy.reviewBot),
    },
    updatedAt?.getTime() ?? null,
  );
  if (change.entry) await publishCompany(source, change);
  const organization = organizationDesk(source);

  const goals = goalDesk(source, { log });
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
        kind: each.kind,
        targetTo: each.targetTo,
        dueDay: each.dueDay,
        rhythm: each.rhythm,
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

  for (const member of members) await organization.set(actor, member);

  const budgets = budgetDesk(source, { log });
  let budgetsSet = 0;
  for (const rule of file.budgets) {
    const scope =
      rule.team !== null
        ? { botId: null, team: `${BOT_KEY}${resolve(rule.team)}` }
        : { botId: rule.botId === null ? null : resolve(rule.botId), team: null };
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
    bots: members.length,
    budgets: budgetsSet,
  };
}
