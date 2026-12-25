import {
  accessOfRecord,
  AccessTargetNotFound,
  BOT_ACCESS,
  BOT_LINK,
  CHANNEL_READER,
  linkOfRecord,
  NO_RIGHTS,
  writeAccessIn,
  writeLinkIn,
  writeReaderIn,
  type BotRights,
} from "@novogent/auth/bot-access";
import { BOT_REACH, FULL_REACH, writeReachIn } from "@novogent/auth/bot-reach";
import { NO_PERMISSIONS, PERSON_PERMISSIONS, writePermissionsIn } from "@novogent/auth/people";
import { closedAccessOf, reopenRestoredIn, RESTORED_ACCESS } from "@novogent/auth/restored-access";
import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { auditEntry } from "@novogent/db/schema/company";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { z } from "zod";

import { AppNotFound, restoreAppIn } from "../apps/desk";
import { APP_AUDIENCE, writeAudienceIn } from "../apps/audience";
import { APP_ASK_LIMITS, DEFAULT_ASK_LIMITS, writeAskLimitsIn } from "../apps/ask-limits";
import { recordPlace, writeRecordIn, type RecordPlace } from "../apps/records";
import { APP_UPLOAD, keepUploadIn } from "../apps/uploads";
import { budgetValuesSchema, type BudgetScope } from "../schemas/budget";
import {
  AUDIT_SUBJECTS,
  botRightsSchema,
  chatReachSchema,
  appAskLimitsSchema,
  appAudienceValuesSchema,
  appRecordValuesSchema,
  appUploadValuesSchema,
  appValuesSchema,
  channelOwnerValuesSchema,
  goalValuesSchema,
  memberValuesSchema,
  ownerValuesSchema,
  operatingPolicySchema,
  autonomyValuesSchema,
  datasetValuesSchema,
  projectValuesSchema,
  viewValuesSchema,
  type AuditEntry,
  type AuditPage,
  type AuditSubject,
} from "../schemas/company";
import { accountValuesSchema, permissionsSchema } from "../schemas/people";
import { ACCOUNT, AccountUnchanged, writeAccountOpenIn } from "./account";
import { SHARED_CONVERSATION } from "@novogent/auth/shared-conversations";
import { settingRecordSchema } from "../schemas/hermes-settings";
import { ANSWER_SUBJECT } from "./answers";
import { GROUP_NOTES } from "./group-notes";
import { scopeOfRule, writeRuleIn } from "./budget";
import { limitValues, scopeOfLimit, WORK_LIMIT, writeLimitIn } from "./work-limits";
import { AUTONOMY, restoreAutonomyIn } from "./autonomy";
import { TEAM_MODEL, teamModelValues, writeTeamModelIn } from "./team-models";
import { TEAM_PAUSE, teamPauseValues, writeTeamPauseIn } from "./team-pause";
import { writeDatasetIn } from "./data";
import { writeGoalIn, writeProjectIn } from "./goals";
import { kindValuesSchema } from "../schemas/kind-values";
import { writeKindIn } from "./kind-records";
import { INITIATIVE, initiativeFields, initiativeValues, writeInitiativeIn } from "./initiative";
import { accountOn, accountPerson, writeAccountIn } from "./messaging-accounts";
import { writeMemberIn } from "./organization";
import { LastOwner, OwnerNotFound, writeOwnerIn } from "./owner";
import { SKILL, skillKind, skillOf, skillReturns } from "./skill-records";
import { toldParts } from "./told";
import { restoreViewIn, ViewNotFound } from "./views";
import { ruleValuesSchema } from "../schemas/rules";
import { restoreRuleIn, RULE_SUBJECT, RuleNotFound, type RuleEffects } from "./rules";
import { entryMoment, recordChange, type Actor } from "@novogent/db/audit";
import { PERSON_COMPUTER, personComputerKind } from "../devices/record";
import { editedFields, ROUTINE_EDIT, routineEditSchema } from "./routine-edits";
import { archivedCardsValue, CARDS_ARCHIVED } from "./finished-cards";
import { NEVER_RULE, neverValues } from "./never-file";
import { PLAN_PRICE, planPriceValues } from "./plan-prices";
import { pricedConnection, priceValues, TOOL_PRICE } from "./tool-prices";
import { NOVOGENT_UPDATE, updateChangeSchema } from "../schemas/updates";
import { workPlaceValueSchema, type WorkPlaceValue } from "../schemas/work-place";
import { checkLength, DEFAULT_POLICY, writePolicy, type PolicyChange } from "./policy";
import { WORK_PLACE } from "./work-place";

/** The entry is not the latest change of its record, so undoing it would lose a later one. */
export class NotUndoable extends Error {
  override name = "NotUndoable";
}

export class EntryNotFound extends Error {
  override name = "EntryNotFound";
}

/** The top-level keys whose values differ between two recorded states. */
function differingKeys(before: unknown, after: unknown): string[] {
  const record = (value: unknown): Record<string, unknown> =>
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const a = record(before);
  const b = record(after);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
    (key) => JSON.stringify(a[key]) !== JSON.stringify(b[key]),
  );
}

const cursorOf = (at: Date, id: string) => `${at.getTime()}.${id}`;

function parseCursor(cursor: string): { at: Date; id: string } | null {
  const dot = cursor.indexOf(".");
  const at = Number(cursor.slice(0, dot));
  if (dot < 1 || !Number.isSafeInteger(at)) return null;
  return { at: new Date(at), id: cursor.slice(dot + 1) };
}

type Entry = typeof auditEntry.$inferSelect;
const recordKey = (entry: Pick<Entry, "subject" | "subjectId">) =>
  `${entry.subject}\u0000${entry.subjectId}`;
const budgetValues = (value: unknown) => budgetValuesSchema.nullable().catch(null).parse(value);
const goalValues = (value: unknown) => goalValuesSchema.nullable().catch(null).parse(value);
const projectValues = (value: unknown) => projectValuesSchema.nullable().catch(null).parse(value);
const kindValues = (value: unknown) => kindValuesSchema.nullable().catch(null).parse(value);
const autonomyValues = (value: unknown) => autonomyValuesSchema.catch({ level: null }).parse(value);
const datasetValues = (value: unknown) => datasetValuesSchema.nullable().catch(null).parse(value);
const memberValues = (value: unknown) => memberValuesSchema.nullable().catch(null).parse(value);
const ownerValues = (value: unknown) => ownerValuesSchema.nullable().catch(null).parse(value);
const viewValues = (value: unknown) => viewValuesSchema.nullable().catch(null).parse(value);
const appValues = (value: unknown) => appValuesSchema.nullable().catch(null).parse(value);
const audienceValues = (value: unknown) =>
  appAudienceValuesSchema.catch({ person: null, everyone: false, people: [] }).parse(value);
const askLimits = (value: unknown) => appAskLimitsSchema.catch(DEFAULT_ASK_LIMITS).parse(value);
const recordValues = (value: unknown) => appRecordValuesSchema.nullable().catch(null).parse(value);
const handOverValues = z.object({ from: z.string(), to: z.string() });
const accessValues = (value: unknown): BotRights =>
  botRightsSchema.catch({ ...NO_RIGHTS }).parse(value);
const ruleValues = (value: unknown) => ruleValuesSchema.nullable().catch(null).parse(value);
const permissionValues = (value: unknown) =>
  permissionsSchema.catch({ ...NO_PERMISSIONS }).parse(value);
const accountOpen = (value: unknown) => accountValuesSchema.catch({ open: true }).parse(value).open;
const linkValues = z.object({ allowed: z.boolean() });
const settingValue = (value: unknown) => settingRecordSchema.safeParse(value).data?.value ?? null;
const workPlaceOf = (value: unknown): WorkPlaceValue =>
  z.object({ value: workPlaceValueSchema }).catch({ value: "people" }).parse(value).value;
export const channelOwnerValues = (value: unknown) =>
  channelOwnerValuesSchema.catch({ named: false, account: null }).parse(value);

/** The outside senders and webhooks a restore closed; the installer writes it into the copy. */
export const RESTORED_SENDERS = "restoredSenders";
const closedSenders = z
  .object({
    senders: z.array(z.object({ profile: z.string(), platform: z.string(), userId: z.string() })),
    settings: z.array(z.object({ profile: z.string(), key: z.string() })),
    webhooks: z.array(z.string()),
  })
  .catch({ senders: [], settings: [], webhooks: [] });

/** What the change log reads of an answer to a Bot (company/answers.ts). */
const keptAnswer = z.object({
  botId: z.string(),
  kind: z.enum(["approval", "value"]),
  asked: z.string().nullable(),
  patterns: z.array(z.string()).nullable(),
});
const answerField = (field: "choice" | "kind" | "asked") =>
  sql`json_extract(coalesce(${auditEntry.after}, ${auditEntry.before}), ${`$.${field}`})`;
// Most answers are a conversation's own. The owners' log lists what holds after it: a step allowed
// for good, and a key or login by its name.
const listedAnswer = or(
  ne(auditEntry.subject, ANSWER_SUBJECT),
  sql`${answerField("choice")} = 'always'`,
  sql`(${answerField("kind")} = 'value' and ${answerField("asked")} is not null)`,
);

/** Whether `id` is a person's answer to a Bot, which `undoAnswer` takes back at the Bot. */
export async function isAnswer(db: Pick<Database, "select">, id: string): Promise<boolean> {
  const [row] = await db
    .select({ subject: auditEntry.subject })
    .from(auditEntry)
    .where(eq(auditEntry.id, id))
    .limit(1);
  return row?.subject === ANSWER_SUBJECT;
}

/** The audit subject of a change to one setting of a Bot's Hermes config; the record is `<bot>:<key>`. */
export const HERMES_SETTING = "hermesSetting";

function settingOf(subjectId: string): { botId: string; key: string } {
  const cut = subjectId.indexOf(":");
  return { botId: subjectId.slice(0, cut), key: subjectId.slice(cut + 1) };
}

/** A routine Novogent paused; the record is `<bot>/<routine>`. */
const ROUTINE = "routine";
const routineValues = z.object({
  on: z.boolean(),
  name: z.string().default(""),
  times: z.number().int().nullable().default(null),
});

export function routineOf(subjectId: string): { botId: string; routineId: string } {
  const cut = subjectId.indexOf("/");
  return { botId: subjectId.slice(0, cut), routineId: subjectId.slice(cut + 1) };
}

/** Who decides on a Bot's messaging channel; the record is `<bot>:<platform>:<the platform's id>`. */
export const CHANNEL_OWNER = "channelOwner";

export function channelOwnerOf(subjectId: string): {
  botId: string;
  platform: string;
  userId: string;
} {
  const [botId = "", platform = "", ...id] = subjectId.split(":");
  return { botId, platform, userId: id.join(":") };
}

/**
 * The names of the people the entries name: a member entry's member and lines before and after,
 * the person leading a team budget and the person an owner or access change names, keyed `person:<id>`.
 */
async function personNames(
  db: Pick<Database, "select">,
  entries: Entry[],
): Promise<Map<string, string>> {
  const ids = new Set<string>();
  for (const entry of entries) {
    if ([PERSON_PERMISSIONS, ACCOUNT, "owner"].includes(entry.subject)) {
      ids.add(entry.subjectId);
      continue;
    }
    if (entry.subject === BOT_ACCESS || entry.subject === CHANNEL_READER) {
      ids.add(accessOfRecord(entry.subjectId).userId);
      continue;
    }
    if (entry.subject === APP_AUDIENCE) {
      const { person, people } = audienceValues(entry.after);
      for (const id of [...(person ? [person] : []), ...people]) ids.add(id);
      continue;
    }
    if (entry.subject === "budget" || entry.subject === AUTONOMY || entry.subject === WORK_LIMIT) {
      const { team } =
        entry.subject === WORK_LIMIT ? scopeOfLimit(entry.subjectId) : scopeOfRule(entry.subjectId);
      if (team?.startsWith("person:")) ids.add(team.slice("person:".length));
      continue;
    }
    if (entry.subject === TEAM_MODEL || entry.subject === TEAM_PAUSE) {
      if (entry.subjectId.startsWith("person:")) ids.add(entry.subjectId.slice("person:".length));
      continue;
    }
    if (entry.subject === RULE_SUBJECT) {
      const team = (ruleValues(entry.after) ?? ruleValues(entry.before))?.team;
      if (team?.startsWith("person:")) ids.add(team.slice("person:".length));
      continue;
    }
    if (entry.subject === "handover") {
      const moved = handOverValues.safeParse(entry.after ?? entry.before);
      for (const key of moved.success ? [moved.data.from, moved.data.to] : [])
        if (key.startsWith("person:")) ids.add(key.slice("person:".length));
      continue;
    }
    if (entry.subject === SHARED_CONVERSATION) {
      const { before, after } = sharedValues.parse({ before: entry.before, after: entry.after });
      for (const id of [...(before?.people ?? []), ...after.people]) ids.add(id);
      continue;
    }
    if (entry.subject !== "member") continue;
    const keys = [
      entry.subjectId,
      memberValues(entry.before)?.reportsTo,
      memberValues(entry.after)?.reportsTo,
    ];
    for (const key of keys) if (key?.startsWith("person:")) ids.add(key.slice("person:".length));
  }
  if (ids.size === 0) return new Map();
  const rows = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(inArray(user.id, [...ids]));
  return new Map(rows.map((row) => [`person:${row.id}`, row.name]));
}

/** What each hand-over entry moved, counted from its parts, for the change log. */
async function handOverSummaries(
  db: Pick<Database, "select">,
  entries: readonly string[],
): Promise<Map<string, { members: number; budget: boolean; facts: number }>> {
  const summaries = new Map<string, { members: number; budget: boolean; facts: number }>();
  for (const id of entries) {
    const [row] = await db
      .select({
        members: sql<number>`sum(${auditEntry.subject} = 'member')`,
        budgets: sql<number>`sum(${auditEntry.subject} = 'budget')`,
        facts: sql<number>`sum(${auditEntry.subject} = 'memory')`,
      })
      .from(auditEntry)
      .where(eq(auditEntry.partOf, id));
    summaries.set(id, {
      members: Number(row?.members ?? 0),
      budget: Number(row?.budgets ?? 0) > 0,
      // A moved fact is two writes: forgotten under one team, saved under the other.
      facts: Math.ceil(Number(row?.facts ?? 0) / 2),
    });
  }
  return summaries;
}

const partsValues = z.object({
  kind: z.enum(["group", "topic"]),
  botIds: z.array(z.string()),
  people: z.array(z.string()),
});
const sharedValues = z.object({ before: partsValues.nullable(), after: partsValues });

/** A page of the audit log, newest first, with the actor's name and whether each change can be undone. */
export async function listAudit(
  db: Database,
  options: { cursor?: string; limit: number; subjects?: readonly AuditSubject[] },
): Promise<AuditPage> {
  const after = options.cursor ? parseCursor(options.cursor) : null;
  const rows = await db
    .select({ entry: auditEntry, name: user.name })
    .from(auditEntry)
    .leftJoin(user, and(eq(auditEntry.actorKind, "person"), eq(user.id, auditEntry.actorId)))
    .where(
      and(
        inArray(auditEntry.subject, [...(options.subjects ?? AUDIT_SUBJECTS)]),
        // A part of a larger change shows as that change.
        isNull(auditEntry.partOf),
        listedAnswer,
        after
          ? or(
              lt(auditEntry.at, after.at),
              and(eq(auditEntry.at, after.at), lt(auditEntry.id, after.id)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(auditEntry.at), desc(auditEntry.id))
    .limit(options.limit + 1);
  const page = rows.slice(0, options.limit);
  const latest = await latestOf(
    db,
    page.map(({ entry }) => entry),
  );
  const people = await personNames(
    db,
    page.map(({ entry }) => entry),
  );
  const handOvers = await handOverSummaries(
    db,
    page.flatMap(({ entry }) => (entry.subject === "handover" ? [entry.id] : [])),
  );
  const entries: AuditEntry[] = page.map(({ entry, name }): AuditEntry => {
    const base = {
      id: entry.id,
      at: entry.at.getTime(),
      actor: {
        kind: entry.actorKind,
        id: entry.actorId,
        name: entry.actorKind === "bot" ? entry.actorId : (name ?? null),
      },
      undoes: entry.undoes,
      undone: entry.undoneBy !== null,
      undoable: latest.get(recordKey(entry)) === entry.id,
    };
    switch (entry.subject) {
      case "budget": {
        const { botId, team } = scopeOfRule(entry.subjectId);
        const known = team ? people.get(team) : undefined;
        return {
          ...base,
          subject: "budget",
          botId,
          team,
          names: team && known ? { [team]: known } : {},
          before: budgetValues(entry.before),
          after: budgetValues(entry.after),
        };
      }
      case WORK_LIMIT: {
        const { of, botId, team } = scopeOfLimit(entry.subjectId);
        const known = team ? people.get(team) : undefined;
        return {
          ...base,
          subject: "limit",
          of,
          botId,
          team,
          names: team && known ? { [team]: known } : {},
          before: limitValues(entry.before),
          after: limitValues(entry.after),
        };
      }
      case AUTONOMY: {
        const { botId, team } = scopeOfRule(entry.subjectId);
        const known = team ? people.get(team) : undefined;
        return {
          ...base,
          subject: "autonomy",
          botId,
          team,
          names: team && known ? { [team]: known } : {},
          before: autonomyValues(entry.before),
          after: autonomyValues(entry.after),
        };
      }
      case TEAM_MODEL:
      case TEAM_PAUSE: {
        const team = entry.subjectId;
        const known = people.get(team);
        const whose = { ...base, team, names: known ? { [team]: known } : {} };
        return entry.subject === TEAM_MODEL
          ? { ...whose, subject: TEAM_MODEL, model: teamModelValues(entry.after)?.model ?? null }
          : { ...whose, subject: TEAM_PAUSE, paused: teamPauseValues(entry.after).paused };
      }
      case INITIATIVE:
        return {
          ...base,
          subject: "initiative",
          botId: entry.subjectId,
          parts: initiativeFields(entry.before, entry.after),
        };
      case "goal":
        return {
          ...base,
          subject: "goal",
          goalId: entry.subjectId,
          before: goalValues(entry.before),
          after: goalValues(entry.after),
        };
      case "project":
        return {
          ...base,
          subject: "project",
          projectId: entry.subjectId,
          before: projectValues(entry.before),
          after: projectValues(entry.after),
        };
      case "workKind":
        return {
          ...base,
          subject: "workKind",
          kindId: entry.subjectId,
          before: kindValues(entry.before),
          after: kindValues(entry.after),
        };
      case "dataset":
        return {
          ...base,
          subject: "dataset",
          datasetId: entry.subjectId,
          before: datasetValues(entry.before),
          after: datasetValues(entry.after),
        };
      case "owner":
        return {
          ...base,
          subject: "owner",
          userId: entry.subjectId,
          person: people.get(`person:${entry.subjectId}`) ?? null,
          before: ownerValues(entry.before),
          after: ownerValues(entry.after),
        };
      case PERSON_PERMISSIONS:
        return {
          ...base,
          subject: "permissions",
          userId: entry.subjectId,
          person: people.get(`person:${entry.subjectId}`) ?? null,
          before: permissionValues(entry.before),
          after: permissionValues(entry.after),
        };
      case ACCOUNT:
        return {
          ...base,
          subject: "account",
          userId: entry.subjectId,
          person: people.get(`person:${entry.subjectId}`) ?? null,
          open: accountOpen(entry.after),
        };
      case BOT_ACCESS: {
        const { botId, userId } = accessOfRecord(entry.subjectId);
        return {
          ...base,
          subject: "botAccess",
          botId,
          userId,
          person: people.get(`person:${userId}`) ?? null,
          before: accessValues(entry.before),
          after: accessValues(entry.after),
        };
      }
      case BOT_LINK:
        return {
          ...base,
          subject: "botLink",
          ...linkOfRecord(entry.subjectId),
          allowed: linkValues.safeParse(entry.after).data?.allowed === true,
        };
      case CHANNEL_READER: {
        const { botId, userId } = accessOfRecord(entry.subjectId);
        return {
          ...base,
          subject: "channelReader",
          botId,
          person: people.get(`person:${userId}`) ?? null,
          allowed: linkValues.safeParse(entry.after).data?.allowed === true,
        };
      }
      case RESTORED_ACCESS: {
        const closed = closedAccessOf(entry.before ?? entry.after);
        return {
          ...base,
          // Access given back is taken away again person by person.
          undoable: base.undoable && entry.undoes === null,
          subject: "restoredAccess",
          people: new Set(closed?.grants.map(({ userId }) => userId)).size,
        };
      }
      case RESTORED_SENDERS:
        // Each comes back where it was let in: a messaging app's page, a webhook, a setting.
        return {
          ...base,
          undoable: false,
          subject: "restoredSenders",
          ...closedSenders.parse(entry.before),
        };
      case ANSWER_SUBJECT: {
        const answer = keptAnswer.parse(entry.after ?? entry.before);
        return {
          ...base,
          undoable: entry.undoes === null && !base.undone && Boolean(answer.patterns?.length),
          subject: "answer",
          botId: answer.botId,
          kind: answer.kind,
          asked: answer.asked,
        };
      }
      case BOT_REACH:
        return {
          ...base,
          subject: "botReach",
          botId: entry.subjectId,
          after: chatReachSchema.catch({ ...FULL_REACH }).parse(entry.after),
        };
      // Undone in the group itself, by somebody who may read it.
      case GROUP_NOTES:
        return { ...base, undoable: false, subject: GROUP_NOTES };
      case SHARED_CONVERSATION: {
        const { before, after } = sharedValues.parse({ before: entry.before, after: entry.after });
        const nameOf = (id: string) => people.get(`person:${id}`);
        const left = before?.people.find((id) => !after.people.includes(id));
        const joined = before ? after.people.filter((id) => !before.people.includes(id)) : [];
        return {
          ...base,
          undoable: false,
          subject: "sharedConversation",
          kind: after.kind,
          botIds: after.botIds,
          people: after.people.flatMap((id) => nameOf(id) ?? []),
          left: left === undefined ? null : (nameOf(left) ?? ""),
          ...(joined.length > 0
            ? { joined: joined.flatMap((id) => nameOf(id) ?? []) }
            : before && left === undefined
              ? { otherBots: true as const }
              : {}),
        };
      }
      case WORK_PLACE: {
        const [before, after] = [workPlaceOf(entry.before), workPlaceOf(entry.after)];
        // Every step to a stricter rule has its own page; undo only turns one off that was turned on.
        return {
          ...base,
          undoable: base.undoable && turnedOn(before, after),
          subject: WORK_PLACE,
          before,
          after,
        };
      }
      case NOVOGENT_UPDATE:
        // Settings, Server changes it back; an installed version goes back with `novogent rollback`.
        return {
          ...base,
          undoable: false,
          subject: NOVOGENT_UPDATE,
          change: updateChangeSchema.parse(entry.after),
        };
      case PERSON_COMPUTER:
        // Only the person changes this, on that computer.
        return {
          ...base,
          undoable: false,
          subject: PERSON_COMPUTER,
          botId: entry.subjectId,
          kind: personComputerKind.parse(z.object({ kind: z.unknown() }).parse(entry.after).kind),
        };
      case "instructions":
        return {
          ...base,
          subject: "instructions",
          botId: entry.subjectId,
          parts: toldParts(entry.after),
        };
      case "skill":
        return {
          ...base,
          undoable: base.undoable && skillReturns(entry),
          subject: "skill",
          ...skillOf(entry.subjectId),
          kind: skillKind(entry),
        };
      case RULE_SUBJECT: {
        const [before, after] = [ruleValues(entry.before), ruleValues(entry.after)];
        const rule = after ?? before;
        const team = rule?.team ?? null;
        const known = team ? people.get(team) : undefined;
        return {
          ...base,
          subject: "rule",
          title: rule?.title ?? "",
          team,
          bot: rule?.bot ?? null,
          names: team && known ? { [team]: known } : {},
          kind: before === null ? "created" : after === null ? "removed" : "changed",
        };
      }
      case "view":
        return {
          ...base,
          subject: "view",
          name: entry.subjectId,
          before: viewValues(entry.before),
          after: viewValues(entry.after),
        };
      case "app":
        return {
          ...base,
          subject: "app",
          name: entry.subjectId,
          before: appValues(entry.before),
          after: appValues(entry.after),
        };
      case APP_AUDIENCE: {
        const { person, everyone, people: opened } = audienceValues(entry.after);
        return {
          ...base,
          subject: "appAudience",
          app: entry.subjectId,
          everyone,
          people: [...(person ? [person] : []), ...opened].flatMap(
            (id) => people.get(`person:${id}`) ?? [],
          ),
        };
      }
      case APP_ASK_LIMITS:
        return {
          ...base,
          subject: "appAskLimits",
          app: entry.subjectId,
          ...askLimits(entry.after),
        };
      case "appRecord": {
        const place = recordPlace(entry.subjectId);
        return {
          ...base,
          subject: "appRecord",
          app: place.app,
          collection: place.collection,
          recordId: place.id,
          kind: entry.before === null ? "created" : entry.after === null ? "removed" : "changed",
        };
      }
      case ROUTINE: {
        const { on, name: routine, times } = routineValues.parse(entry.after);
        return {
          ...base,
          // Undoing that a routine runs again would pause it: its own switch does that.
          undoable: base.undoable && !on,
          subject: ROUTINE,
          ...routineOf(entry.subjectId),
          name: routine,
          on,
          times,
        };
      }
      case PLAN_PRICE:
        return {
          ...base,
          undoable: base.undoable && entry.undoes === null,
          subject: PLAN_PRICE,
          before: planPriceValues(entry.before),
          after: planPriceValues(entry.after),
        };
      case NEVER_RULE: {
        const [before, after] = [neverValues(entry.before), neverValues(entry.after)];
        return {
          ...base,
          undoable: base.undoable && (before !== null || after !== null),
          subject: NEVER_RULE,
          added: after !== null,
          rule: after ?? before,
        };
      }
      case TOOL_PRICE:
        return {
          ...base,
          undoable: base.undoable && entry.undoes === null,
          subject: TOOL_PRICE,
          ...pricedConnection(entry.subjectId),
          tools: Object.keys(priceValues(entry.after)?.prices ?? {}).length,
        };
      case ROUTINE_EDIT: {
        const [before, after] = [entry.before, entry.after].map((value) =>
          routineEditSchema.parse(value),
        );
        return {
          ...base,
          undoable: base.undoable && entry.undoes === null,
          subject: ROUTINE_EDIT,
          ...routineOf(entry.subjectId),
          name: after?.name ?? "",
          fields: before && after ? editedFields(before, after) : [],
        };
      }
      case CARDS_ARCHIVED:
        return {
          ...base,
          undoable: base.undoable && entry.undoes === null,
          subject: CARDS_ARCHIVED,
          titles: archivedCardsValue.parse(entry.after).cards.map(({ title }) => title),
        };
      case APP_UPLOAD: {
        const place = appUploadValuesSchema.safeParse(entry.after ?? entry.before);
        return {
          ...base,
          subject: "appUpload",
          app: place.data?.app ?? "",
          collection: place.data?.collection ?? "",
          kind: entry.after === null ? "removed" : "created",
        };
      }
      case "handover": {
        const moved = handOverValues.safeParse(entry.after ?? entry.before);
        const from = moved.success ? moved.data.from : entry.subjectId;
        const to = moved.success ? moved.data.to : entry.subjectId;
        const names = Object.fromEntries(
          [from, to].flatMap((key) => {
            const known = people.get(key);
            return known ? [[key, known]] : [];
          }),
        );
        const summary = handOvers.get(entry.id) ?? { members: 0, budget: false, facts: 0 };
        return { ...base, subject: "handover", from, to, names, ...summary };
      }
      case "member": {
        const before = memberValues(entry.before);
        const after = memberValues(entry.after);
        const names = Object.fromEntries(
          [entry.subjectId, before?.reportsTo, after?.reportsTo].flatMap((key) => {
            const known = key ? people.get(key) : undefined;
            return key && known ? [[key, known]] : [];
          }),
        );
        return { ...base, subject: "member", member: entry.subjectId, names, before, after };
      }
      case HERMES_SETTING:
        return {
          ...base,
          subject: "hermesSetting",
          ...settingOf(entry.subjectId),
          before: settingValue(entry.before),
          after: settingValue(entry.after),
        };
      case CHANNEL_OWNER:
        return {
          ...base,
          subject: "channelOwner",
          ...channelOwnerOf(entry.subjectId),
          before: channelOwnerValues(entry.before),
          after: channelOwnerValues(entry.after),
        };
      default:
        return {
          ...base,
          subject: "policy",
          fields: differingKeys(entry.before, entry.after),
          reach: entry.reach ?? null,
        };
    }
  });
  const last = page.at(-1);
  return {
    entries,
    next: rows.length > options.limit && last ? cursorOf(last.entry.at, last.entry.id) : null,
  };
}

/** The latest entry of each record, by subject and record id. */
export async function latestOf(
  db: Pick<Database, "select">,
  records: Pick<Entry, "subject" | "subjectId">[],
): Promise<Map<string, string>> {
  const latest = new Map<string, string>();
  const unique = new Map(records.map((record) => [recordKey(record), record]));
  for (const [key, { subject, subjectId }] of unique) {
    const [row] = await db
      .select({ id: auditEntry.id })
      .from(auditEntry)
      .where(and(eq(auditEntry.subject, subject), eq(auditEntry.subjectId, subjectId)))
      // Two changes in one millisecond tie on `at`; the row's insert order says which came last.
      .orderBy(desc(auditEntry.at), desc(sql`${auditEntry}.rowid`))
      .limit(1);
    if (row) latest.set(key, row.id);
  }
  return latest;
}

/**
 * What an undo changed: the operating policy, a budget, a goal, a project, the organization, a view,
 * an app or an app's record.
 */
export type UndoneChange =
  | { subject: "policy"; change: PolicyChange }
  | ({ subject: "budget" } & BudgetScope)
  | { subject: "limit" }
  | { subject: "autonomy" }
  | { subject: typeof TEAM_MODEL }
  | { subject: typeof TEAM_PAUSE }
  | { subject: "initiative" }
  | { subject: "goal" }
  | { subject: "project" }
  | { subject: "workKind" }
  | { subject: "dataset" }
  | { subject: "member" }
  | { subject: "owner" }
  | { subject: "permissions" }
  | { subject: "account" }
  | { subject: "botAccess" }
  | { subject: "botLink" }
  | { subject: "channelReader" }
  | { subject: "restoredAccess" }
  | { subject: "botReach"; botId: string }
  | { subject: "view" }
  | { subject: "rule"; effects: RuleEffects }
  | { subject: "app"; name: string }
  | { subject: "appAudience" }
  | { subject: "appAskLimits" }
  | { subject: "appRecord"; place: RecordPlace }
  | { subject: "appUpload" };

/**
 * Restores the value a change replaced, as a change of its own that names the one it undoes. Only
 * a record's latest change can be undone, so undoing an undo puts the undone change back.
 */
export async function undoChange(db: Database, actor: Actor, id: string): Promise<UndoneChange> {
  return db.transaction(
    async (tx): Promise<UndoneChange> => {
      const [entry] = await tx.select().from(auditEntry).where(eq(auditEntry.id, id)).limit(1);
      if (!entry || !(AUDIT_SUBJECTS as readonly string[]).includes(entry.subject))
        throw new EntryNotFound(id);
      // Who may do what is an owner's own decision, on their own device (ADR-029).
      if (
        actor.kind === "bot" &&
        [
          "owner",
          PERSON_PERMISSIONS,
          ACCOUNT,
          BOT_ACCESS,
          BOT_LINK,
          RESTORED_ACCESS,
          CHANNEL_READER,
          BOT_REACH,
          APP_AUDIENCE,
          APP_ASK_LIMITS,
          ANSWER_SUBJECT,
          CHANNEL_OWNER,
          WORK_PLACE,
        ].includes(entry.subject)
      )
        throw new ORPCError("FORBIDDEN", {
          message: "Only an owner on their own device does this.",
        });
      const latest = await latestOf(tx, [entry]);
      if (latest.get(recordKey(entry)) !== entry.id) throw new NotUndoable(id);
      // Instructions, skills, Hermes settings and who decides on a channel live in Hermes, so their
      // undo writes there first (company/instructions.ts, company/skills.ts, `changeHermesSetting`,
      // `changePlatform`), and so do the rule on where Bots work (company/work-place-change.ts) and
      // what they never do (company/never-rules.ts); a
      // hand-over moves memory in Honcho too (company/handover.ts), and an answer is taken back at
      // the Bot (`isAnswer`).
      // A person out of a conversation stays out: the others may have written for the readers left.
      if (
        [
          "instructions",
          SKILL,
          "handover",
          HERMES_SETTING,
          ROUTINE_EDIT,
          CARDS_ARCHIVED,
          TOOL_PRICE,
          PLAN_PRICE,
          NEVER_RULE,
          CHANNEL_OWNER,
          SHARED_CONVERSATION,
          GROUP_NOTES,
          RESTORED_SENDERS,
          ANSWER_SUBJECT,
          WORK_PLACE,
          PERSON_COMPUTER,
          NOVOGENT_UPDATE,
        ].includes(entry.subject)
      )
        throw new NotUndoable(id);
      if (entry.subject === "budget") {
        const scope = scopeOfRule(entry.subjectId);
        await writeRuleIn(tx, actor, scope, budgetValues(entry.before), { undoes: entry.id });
        return { subject: "budget", ...scope };
      }
      if (entry.subject === WORK_LIMIT) {
        await writeLimitIn(tx, actor, entry.subjectId, limitValues(entry.before), {
          undoes: entry.id,
        });
        return { subject: "limit" };
      }
      if (entry.subject === "goal") {
        // A goal that did not exist before the change goes back to not showing: it is archived.
        const after = goalValues(entry.after);
        const back = goalValues(entry.before) ?? (after ? { ...after, archived: true } : null);
        if (!back) throw new NotUndoable(id);
        await writeGoalIn(tx, actor, entry.subjectId, back, { undoes: entry.id });
        return { subject: "goal" };
      }
      if (entry.subject === "project") {
        const after = projectValues(entry.after);
        const back = projectValues(entry.before) ?? (after ? { ...after, archived: true } : null);
        if (!back) throw new NotUndoable(id);
        await writeProjectIn(tx, actor, entry.subjectId, back, { undoes: entry.id });
        return { subject: "project" };
      }
      if (entry.subject === "workKind") {
        const after = kindValues(entry.after);
        const back = kindValues(entry.before) ?? (after ? { ...after, archived: true } : null);
        if (!back) throw new NotUndoable(id);
        await writeKindIn(tx, actor, entry.subjectId, back, { undoes: entry.id });
        return { subject: "workKind" };
      }
      if (entry.subject === AUTONOMY) {
        await restoreAutonomyIn(tx, actor, entry, autonomyValues(entry.before).level);
        return { subject: "autonomy" };
      }
      if (entry.subject === TEAM_MODEL) {
        const back = teamModelValues(entry.before);
        await writeTeamModelIn(tx, actor, entry.subjectId, back, { undoes: entry.id });
        return { subject: TEAM_MODEL };
      }
      if (entry.subject === TEAM_PAUSE) {
        const { paused } = teamPauseValues(entry.before);
        await writeTeamPauseIn(tx, actor, entry.subjectId, paused, { undoes: entry.id });
        return { subject: TEAM_PAUSE };
      }
      if (entry.subject === INITIATIVE) {
        const parts = initiativeFields(entry.before, entry.after);
        const back = initiativeValues(entry.before);
        await writeInitiativeIn(
          tx,
          actor,
          entry.subjectId,
          {
            ...(parts.includes("advice") ? { advice: back.advice } : {}),
            ...(parts.includes("wishes") ? { wishes: back.wishes } : {}),
            ...(parts.includes("learned") ? { learned: back.learned } : {}),
          },
          { undoes: entry.id },
        );
        return { subject: "initiative" };
      }
      if (entry.subject === "dataset") {
        const after = datasetValues(entry.after);
        const back = datasetValues(entry.before) ?? (after ? { ...after, archived: true } : null);
        if (!back) throw new NotUndoable(id);
        await writeDatasetIn(tx, actor, entry.subjectId, back, { undoes: entry.id });
        return { subject: "dataset" };
      }
      if (entry.subject === "owner") {
        const back = ownerValues(entry.before);
        if (!back) throw new NotUndoable(id);
        await writeOwnerIn(tx, actor, entry.subjectId, back.owner, { undoes: entry.id }).catch(
          (error: unknown) => {
            // The account is gone, or taking the flag back would leave no owner.
            if (error instanceof OwnerNotFound || error instanceof LastOwner)
              throw new NotUndoable(id);
            throw error;
          },
        );
        return { subject: "owner" };
      }
      if (entry.subject === PERSON_PERMISSIONS) {
        const back = permissionValues(entry.before);
        await writePermissionsIn(tx, actor, entry.subjectId, back, { undoes: entry.id }).catch(
          (error: unknown) => {
            if (error instanceof AccessTargetNotFound) throw new NotUndoable(id);
            throw error;
          },
        );
        return { subject: "permissions" };
      }
      if (entry.subject === ACCOUNT) {
        // Whoever undoes an opening would close their own account when it is theirs.
        const open = accountOpen(entry.before);
        if (!open && actor.id === entry.subjectId) throw new NotUndoable(id);
        await writeAccountOpenIn(tx, actor, entry.subjectId, open, { undoes: entry.id }).catch(
          (error: unknown) => {
            if (
              error instanceof OwnerNotFound ||
              error instanceof AccountUnchanged ||
              error instanceof LastOwner
            )
              throw new NotUndoable(id);
            throw error;
          },
        );
        return { subject: "account" };
      }
      if (entry.subject === BOT_ACCESS) {
        await writeAccessIn(
          tx,
          actor,
          accessOfRecord(entry.subjectId),
          accessValues(entry.before),
          { undoes: entry.id },
        ).catch((error: unknown) => {
          // The account or the Bot is gone, so its access has nowhere to come back to.
          if (error instanceof AccessTargetNotFound) throw new NotUndoable(id);
          throw error;
        });
        return { subject: "botAccess" };
      }
      if (entry.subject === BOT_LINK) {
        const back = linkValues.safeParse(entry.before);
        if (!back.success) throw new NotUndoable(id);
        const link = linkOfRecord(entry.subjectId);
        await writeLinkIn(tx, actor, link, back.data.allowed, { undoes: entry.id }).catch(
          (error: unknown) => {
            if (error instanceof AccessTargetNotFound) throw new NotUndoable(id);
            throw error;
          },
        );
        return { subject: "botLink" };
      }
      if (entry.subject === CHANNEL_READER) {
        const back = linkValues.safeParse(entry.before);
        if (!back.success) throw new NotUndoable(id);
        const target = accessOfRecord(entry.subjectId);
        await writeReaderIn(tx, actor, target, back.data.allowed, { undoes: entry.id }).catch(
          (error: unknown) => {
            // The person has no right on the Bot any more, so there is nothing to let them read.
            if (error instanceof AccessTargetNotFound) throw new NotUndoable(id);
            throw error;
          },
        );
        return { subject: "channelReader" };
      }
      if (entry.subject === RESTORED_ACCESS) {
        const closed = closedAccessOf(entry.before);
        if (!closed) throw new NotUndoable(id);
        await reopenRestoredIn(tx, actor, entry, closed);
        return { subject: "restoredAccess" };
      }
      if (entry.subject === BOT_REACH) {
        const back = chatReachSchema.safeParse(entry.before);
        if (!back.success) throw new NotUndoable(id);
        const botId = entry.subjectId;
        await writeReachIn(tx, actor, botId, back.data, { undoes: entry.id }).catch(
          (error: unknown) => {
            if (error instanceof AccessTargetNotFound) throw new NotUndoable(id);
            throw error;
          },
        );
        return { subject: "botReach", botId };
      }
      if (entry.subject === RULE_SUBJECT) {
        const effects = await restoreRuleIn(tx, actor, entry.subjectId, entry.before, {
          undoes: entry.id,
        }).catch((error: unknown) => {
          if (error instanceof RuleNotFound) throw new NotUndoable(id);
          throw error;
        });
        return { subject: "rule", effects };
      }
      if (entry.subject === "view") {
        await restoreViewIn(tx, actor, entry.subjectId, viewValues(entry.before), entry.id).catch(
          (error: unknown) => {
            if (error instanceof ViewNotFound) throw new NotUndoable(id);
            throw error;
          },
        );
        return { subject: "view" };
      }
      if (entry.subject === "app") {
        await restoreAppIn(tx, actor, entry.subjectId, appValues(entry.before), entry.id).catch(
          (error: unknown) => {
            if (error instanceof AppNotFound) throw new NotUndoable(id);
            throw error;
          },
        );
        return { subject: "app", name: entry.subjectId };
      }
      if (entry.subject === APP_AUDIENCE) {
        const back = audienceValues(entry.before);
        // Everyone it named is gone, so there is nothing to put back.
        if (!(await writeAudienceIn(tx, actor, entry.subjectId, back, { undoes: entry.id })))
          throw new NotUndoable(id);
        return { subject: "appAudience" };
      }
      if (entry.subject === APP_ASK_LIMITS) {
        await writeAskLimitsIn(tx, actor, entry.subjectId, askLimits(entry.before), {
          undoes: entry.id,
        });
        return { subject: "appAskLimits" };
      }
      if (entry.subject === "appRecord") {
        const before = recordValues(entry.before);
        const place = recordPlace(entry.subjectId);
        await writeRecordIn(tx, actor, place, before?.data, { undoes: entry.id });
        return { subject: "appRecord", place };
      }
      if (entry.subject === APP_UPLOAD) {
        const kept = entry.before !== null;
        // A file removed long enough ago is gone for good.
        if (!(await keepUploadIn(tx, actor, entry.subjectId, kept, { undoes: entry.id })))
          throw new NotUndoable(id);
        return { subject: "appUpload" };
      }
      if (entry.subject === "member") {
        const back = memberValues(entry.before) ?? { title: null, reportsTo: null, keeps: null };
        await writeMemberIn(tx, actor, entry.subjectId, back, { undoes: entry.id });
        return { subject: "member" };
      }
      const previous = operatingPolicySchema.parse({
        // An entry written before the policy had one of its fields leaves that field at its default.
        ...DEFAULT_POLICY,
        ...z.record(z.string(), z.unknown()).parse(entry.before),
      });
      checkLength(previous);
      return {
        subject: "policy",
        change: await writePolicy(tx, actor, previous, { undoes: entry.id }),
      };
    },
    { behavior: "immediate" },
  );
}

export async function recordSettingChange(
  db: Database,
  actor: Actor,
  botId: string,
  written: { key: string; before: unknown; after: unknown; changed: boolean },
  undoes: string | null,
) {
  if (!written.changed) return;
  await db.transaction(
    async (tx) => {
      await recordChange(tx, {
        actor,
        at: await entryMoment(tx),
        subject: HERMES_SETTING,
        subjectId: `${botId}:${written.key}`,
        before: { value: written.before },
        after: { value: written.after },
        undoes,
      });
    },
    { behavior: "immediate" },
  );
}

/** Records a repair of a setting Hermes found fault with. Its undo puts that value back unchecked. */
export async function recordSettingRepair(
  db: Database,
  actor: Actor,
  botId: string,
  written: { key: string; before: unknown; after: unknown; changed: boolean },
): Promise<string | null> {
  if (!written.changed) return null;
  return db.transaction(
    async (tx) =>
      recordChange(tx, {
        actor,
        at: await entryMoment(tx),
        subject: HERMES_SETTING,
        subjectId: `${botId}:${written.key}`,
        before: { value: written.before, repaired: true },
        after: { value: written.after },
        undoes: null,
      }),
    { behavior: "immediate" },
  );
}

/**
 * Records who was named or removed on a Bot's messaging channel, by the platform's own ids, and with
 * `link` also writes whose account one of them is; `named` there says whether they decide now.
 * Answers whether anything changed.
 */
export async function recordChannelOwners(
  db: Database,
  actor: Actor,
  { botId, platform }: { botId: string; platform: string },
  changes: readonly { id: string; named: boolean }[],
  undoes: string | null,
  link?: { id: string; named: boolean; userId: string | null },
): Promise<boolean> {
  return db.transaction(
    async (tx) => {
      const linked = (id: string) =>
        link !== undefined && accountOn(platform, id) === accountOn(platform, link.id);
      const rows = changes.map(({ id, named }) => ({ id, was: !named, named }));
      if (link && !rows.some(({ id }) => linked(id)))
        rows.push({ id: link.id, was: link.named, named: link.named });
      let changed = false;
      for (const { id, was, named } of rows) {
        const account = { botId, platform, id };
        const held = await accountPerson(tx, account);
        const holds = link && linked(id) ? link.userId : named ? held : null;
        if (was === named && held === holds) continue;
        if (held !== holds) await writeAccountIn(tx, account, holds);
        await recordChange(tx, {
          actor,
          at: await entryMoment(tx),
          subject: CHANNEL_OWNER,
          subjectId: `${botId}:${platform}:${id}`,
          before: { named: was, account: held },
          after: { named, account: holds },
          undoes,
        });
        changed = true;
      }
      return changed;
    },
    { behavior: "immediate" },
  );
}

/** The entry `id` when it is of `subject`, else null; throws when a later change came after it. */
export async function latestEntry(
  db: Pick<Database, "select">,
  id: string,
  subject: AuditSubject,
): Promise<Entry | null> {
  const [entry] = await db.select().from(auditEntry).where(eq(auditEntry.id, id)).limit(1);
  if (!entry) throw new EntryNotFound(id);
  if (entry.subject !== subject) return null;
  const latest = await latestOf(db, [entry]);
  if (latest.get(recordKey(entry)) !== entry.id) throw new NotUndoable(id);
  return entry;
}

/**
 * The value a change replaced, when `id` is a Hermes setting's entry: what its undo writes back.
 * Null for an entry of another subject; only the latest change of a Bot's setting can be undone.
 */
export async function replacedHermesSetting(
  db: Pick<Database, "select">,
  id: string,
): Promise<{ botId: string; key: string; value: unknown; repaired: boolean } | null> {
  const entry = await latestEntry(db, id, HERMES_SETTING);
  return (
    entry && {
      ...settingOf(entry.subjectId),
      value: settingValue(entry.before),
      repaired: settingRecordSchema.safeParse(entry.before).data?.repaired === true,
    }
  );
}

/** The routine a pause of Novogent's stopped, when `id` is such an entry. */
export async function pausedRoutine(
  db: Pick<Database, "select">,
  id: string,
): Promise<{ botId: string; routineId: string; name: string } | null> {
  const entry = await latestEntry(db, id, ROUTINE);
  if (!entry) return null;
  const { on, name } = routineValues.parse(entry.after);
  if (on) throw new NotUndoable(id);
  return { ...routineOf(entry.subjectId), name };
}

/** Undoing one strict rule set over another would set the other without the look at what it stops. */
const turnedOn = (before: WorkPlaceValue, after: WorkPlaceValue) =>
  before === "people" && after !== "people";

/** Whether `id` turned on a rule on where Bots work, which its undo turns off. */
export async function turnedOnWorkPlace(
  db: Pick<Database, "select">,
  id: string,
): Promise<boolean> {
  const entry = await latestEntry(db, id, WORK_PLACE);
  if (entry && !turnedOn(workPlaceOf(entry.before), workPlaceOf(entry.after)))
    throw new NotUndoable(id);
  return entry !== null;
}

/**
 * As `replacedHermesSetting`, for who decides on a messaging channel: whether they did before, and
 * whose account it was.
 */
export async function replacedChannelOwner(
  db: Pick<Database, "select">,
  id: string,
): Promise<{
  botId: string;
  platform: string;
  userId: string;
  named: boolean;
  account: string | null;
} | null> {
  const entry = await latestEntry(db, id, CHANNEL_OWNER);
  return entry && { ...channelOwnerOf(entry.subjectId), ...channelOwnerValues(entry.before) };
}
