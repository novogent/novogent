import type { Database } from "@novogent/db";
import { auditEntry } from "@novogent/db/schema/company";
import { HermesApiError, skills, skillWriting, type HermesHub } from "@novogent/hermes";
import { and, desc, eq, like, or } from "drizzle-orm";

import type { SkillChange } from "../schemas/abilities";
import { EntryNotFound, latestOf, NotUndoable } from "./audit";
import { entryMoment, recordChange, type Actor } from "./policy";
import {
  SKILL,
  skillKind,
  skillOf,
  skillRecordId,
  skillReturns,
  skillStep,
  skillTextSchema,
} from "./skill-records";

// What people and Bots change in skills through Novogent. Hermes keeps the files and its own ledger
// of what a Bot learned; a text written over HTTP gets no ledger entry, so the company's change log
// keeps every change with the texts before and after it, which its undo puts back.

/** Records a change to the skill `name`; the entry's id undoes it. */
export async function recordSkill(
  db: Database,
  actor: Actor,
  name: string,
  step: skillWriting.SkillStep,
  undoes: string | null = null,
): Promise<string> {
  return db.transaction(
    async (tx) =>
      recordChange(tx, {
        actor,
        at: await entryMoment(tx),
        subject: SKILL,
        subjectId: skillRecordId(step.holder, name),
        before: step.before,
        after: step.after,
        undoes,
      }),
    { behavior: "immediate" },
  );
}

/**
 * Undoes a skill's recorded change and records that. Returns false for an entry of another subject;
 * {@link NotUndoable} once the skill changed since, or its Bot is gone.
 */
export async function undoSkill(
  db: Database,
  hub: () => Promise<HermesHub>,
  actor: Actor,
  id: string,
): Promise<boolean> {
  const [entry] = await db.select().from(auditEntry).where(eq(auditEntry.id, id)).limit(1);
  if (!entry) throw new EntryNotFound(id);
  if (entry.subject !== SKILL) return false;
  if (![...(await latestOf(db, [entry])).values()].includes(id)) throw new NotUndoable(id);
  const { skill } = skillOf(entry.subjectId);
  const back = await skillWriting
    .undoSkillStep(await hub(), skill, skillStep(entry))
    .catch((error: unknown) => {
      if (
        error instanceof skillWriting.SkillChanged ||
        error instanceof skillWriting.SkillTaken ||
        error instanceof skillWriting.SkillFixed ||
        error instanceof skillWriting.SkillRefused ||
        error instanceof skills.SkillUnknown ||
        // Hermes no longer has the Bot.
        (error instanceof HermesApiError && error.status === 404)
      )
        throw new NotUndoable(id);
      throw error;
    });
  await recordSkill(db, actor, skill, back, id);
  return true;
}

const BY = { agent: "bot", curator: "review", user: "person" } as const;

/**
 * The newest changes to the skills a Bot has: what it and its background review learned, from
 * Hermes's ledger, and what was written through Novogent, its own skills' and the company's.
 */
export async function recentSkillChanges(
  db: Database,
  hub: HermesHub,
  botId: string,
  limit: number,
): Promise<SkillChange[]> {
  const [learned, written, shared] = await Promise.all([
    skills.skillChanges(hub, botId, limit),
    db
      .select()
      .from(auditEntry)
      .where(
        and(
          eq(auditEntry.subject, SKILL),
          or(like(auditEntry.subjectId, `${botId}:%`), like(auditEntry.subjectId, ":%")),
        ),
      )
      .orderBy(desc(auditEntry.at), desc(auditEntry.id))
      .limit(limit),
    skillWriting.companySkillNames(hub),
  ]);
  const latest = await latestOf(db, written);
  // A removal Novogent made stands in Hermes's ledger too, and so does its undo.
  const ledgered = new Set(
    written.flatMap(({ before }) => {
      const back = skillTextSchema.safeParse(before).data?.back;
      return back && "ledger" in back ? [back.ledger] : [];
    }),
  );
  const fromLedger = learned
    .filter(({ id, restores }) => !ledgered.has(id) && !(restores && ledgered.has(restores)))
    .map(({ id, at, actor, kind, skill, undoable }) => ({
      id,
      at,
      by: BY[actor],
      kind,
      skill,
      // Hermes would write a skill that became the company's back into the Bot's own profile.
      undoable: undoable && !shared.has(skill),
    }));
  const fromLog = written.map((entry) => {
    const kind = skillKind(entry);
    const { botId: holder, skill } = skillOf(entry.subjectId);
    return {
      id: entry.id,
      at: entry.at,
      by: entry.actorKind === "bot" ? ("bot" as const) : ("person" as const),
      kind: entry.undoes && kind !== "removed" ? ("restored" as const) : kind,
      skill,
      // A Bot's own skill that became the company's has its changes there from then on.
      undoable:
        [...latest.values()].includes(entry.id) &&
        skillReturns(entry) &&
        !(holder && shared.has(skill)),
    };
  });
  return [...fromLedger, ...fromLog]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, limit);
}
