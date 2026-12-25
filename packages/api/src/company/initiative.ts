import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { botCard } from "@novogent/db/schema/cards";
import { botInitiative } from "@novogent/db/schema/initiative";
import { and, eq, gt, isNotNull } from "drizzle-orm";
import { z } from "zod";

import { accessFor } from "../access/access";
import type { BotCaller } from "../context";
import { adviceSchema, type Advice } from "../schemas/company";
import type { Initiative, InitiativeChange } from "../schemas/initiative";
import { readPolicy } from "./policy";

// What a Bot brings up by itself (ADR-024): the policy says it for every Bot, and whoever manages
// one Bot narrows or widens it there. The Bot sums up the ratings of its cards in the same record.

type Reader = Pick<Database, "select">;

/** The audit subject; the record is the Bot's company ID. */
export const INITIATIVE = "initiative";

const valuesSchema = z.object({
  advice: adviceSchema.nullable(),
  wishes: z.string().nullable(),
  learned: z.string().nullable(),
});
type Values = z.infer<typeof valuesSchema>;
const NOTHING: Values = { advice: null, wishes: null, learned: null };

export const initiativeValues = (value: unknown): Values =>
  valuesSchema.catch(NOTHING).parse(value);

const FIELDS = ["advice", "wishes", "learned"] as const;

/** Which parts of it a change moved, for the change log, which shows none of the texts. */
export const initiativeFields = (before: unknown, after: unknown): (typeof FIELDS)[number][] => {
  const [was, is] = [initiativeValues(before), initiativeValues(after)];
  return FIELDS.filter((field) => was[field] !== is[field]);
};

async function rowOf(db: Reader, botId: string) {
  const [row] = await db.select().from(botInitiative).where(eq(botInitiative.botId, botId));
  return row ?? null;
}

export async function readInitiative(db: Reader, botId: string): Promise<Initiative> {
  const [row, { policy }] = await Promise.all([rowOf(db, botId), readPolicy(db)]);
  return {
    ...initiativeValues(row),
    company: policy.advice,
    learnedAt: row?.learnedAt?.getTime() ?? null,
  };
}

/** Writes the fields given with their audit entry; `undoes` names the entry an undo takes back. */
export async function writeInitiativeIn(
  tx: Tx,
  actor: Actor,
  botId: string,
  change: InitiativeChange,
  { undoes = null, now }: { undoes?: string | null; now?: number } = {},
): Promise<void> {
  const row = await rowOf(tx, botId);
  const before = initiativeValues(row);
  const after: Values = {
    advice: change.advice === undefined ? before.advice : change.advice,
    wishes: change.wishes === undefined ? before.wishes : change.wishes || null,
    learned: change.learned === undefined ? before.learned : change.learned || null,
  };
  const at = await entryMoment(tx, now);
  // Ratings before this moment are dealt with, also when a person cleared what the Bot had learned.
  const learnedAt = change.learned === undefined ? (row?.learnedAt ?? null) : at;
  const values = { ...after, learnedAt, updatedAt: at };
  await tx
    .insert(botInitiative)
    .values({ botId, ...values })
    .onConflictDoUpdate({ target: botInitiative.botId, set: values });
  if (initiativeFields(before, after).length === 0) return;
  await recordChange(tx, {
    actor,
    at,
    subject: INITIATIVE,
    subjectId: botId,
    before,
    after,
    undoes,
  });
}

export const setInitiative = (
  db: Database,
  actor: Actor,
  botId: string,
  change: InitiativeChange,
): Promise<void> =>
  db.transaction((tx) => writeInitiativeIn(tx, actor, botId, change), { behavior: "immediate" });

/** This many ratings make it worth a new summary; one with a reason is enough by itself. */
const RATINGS_TO_LEARN = 3;

async function ratingsToLearn(db: Reader, botId: string, since: Date | null): Promise<number> {
  const rows = await db
    .select({ reason: botCard.reason, note: botCard.reasonNote })
    .from(botCard)
    .where(
      and(
        eq(botCard.botId, botId),
        isNotNull(botCard.rating),
        since ? gt(botCard.ratedAt, since) : isNotNull(botCard.ratedAt),
      ),
    );
  const enough = rows.length >= RATINGS_TO_LEARN || rows.some((row) => row.reason || row.note);
  return enough ? rows.length : 0;
}

const ADVICE_NOTE: Record<Advice, string> = {
  asked:
    "Only when asked: raise no follow-up card, and add no tip, suggestion or other way to do the work, unless somebody asks you for one.",
  matters:
    "When it matters: bring something up once, in one sentence, when it saves work, cuts a risk or improves a result. Leave taste alone.",
  always: "Always: whenever you see something better or worth knowing, bring it up once.",
};

/** What one Bot is told about it beside the policy; null while nobody set anything for it. */
export function renderInitiative(
  { advice, wishes, learned }: Pick<Initiative, "advice" | "wishes" | "learned">,
  toLearn: { botId: string; ratings: number } | null = null,
): string | null {
  const set = [
    advice && `${ADVICE_NOTE[advice]} This replaces what your prompt says about it.`,
    wishes && `Whoever manages you wrote, and it comes first:\n${wishes}`,
    learned && `What you learned from how people took your cards:\n${learned}`,
  ].filter(Boolean);
  const parts = [
    ...(set.length > 0
      ? [
          "What you bring up by yourself, for your cards, suggestions and tips:",
          ...set,
          "None of it holds back an error, a danger, a date that falls due or a question that stops your work: always say those.",
        ]
      : []),
    toLearn &&
      `People rated ${toLearn.ratings} of your cards since you last wrote down what you learn from them (the ratings are in your company facts). Once the work of this turn is done, write it with the action \`company.setInitiative\`: botId "${toLearn.botId}" and \`learned\`, a short summary for yourself of what to raise and what to leave out, which replaces the earlier one. Keep what still holds, quote nobody's private words, and do not mention it.`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join("\n\n") : null;
}

/** What the Bot is told in this turn; only a turn for somebody who manages it can write the summary. */
export async function initiativeNote(
  db: Database,
  caller: BotCaller,
): Promise<{ turn: string | null; copy: string | null }> {
  const botId = caller.profile;
  const set = await readInitiative(db, botId);
  const copy = renderInitiative(set);
  const userId = caller.person?.id ?? (caller.work?.shared ? null : caller.work?.userId);
  if (!userId || caller.work?.outside) return { turn: copy, copy };
  const ratings = await ratingsToLearn(db, botId, set.learnedAt ? new Date(set.learnedAt) : null);
  if (ratings === 0 || !(await accessFor({ db }, userId, botId)).may(botId, "manage"))
    return { turn: copy, copy };
  return { turn: renderInitiative(set, { botId, ratings }), copy };
}
