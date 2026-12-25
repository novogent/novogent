import { ORPCError } from "@orpc/server";
import type { CallerActor } from "../index";
import { skillAction } from "./skill-actions";
import { runSkillAction } from "./ability-dispatch";
import { BindingError, type BoundProfile } from "./bindings";
import type { CompanySource } from "./installations";
import { locateProfile } from "./profile-dispatch";
import { changeKnowledge } from "./delivery";
import type { Database } from "@novogent/db";
import { auditEntry } from "@novogent/db/schema/company";
import { HermesApiError, NoSuchBot, skills, skillWriting, type HermesHub } from "@novogent/hermes";
import { and, desc, eq, like, or } from "drizzle-orm";

import type { SkillChange } from "../schemas/abilities";
import { EntryNotFound, latestOf, NotUndoable } from "./audit";
import { botIdOf, profileName } from "./identity";
import { entryMoment, recordChange, type Actor } from "@novogent/db/audit";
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

/** A removed skill also remembers each reader's switch. A deleted reader gets no switch back. */
function mapStep(
  step: skillWriting.SkillStep,
  convert: (id: string) => string,
): skillWriting.SkillStep {
  function text(value: skillWriting.SkillText | null) {
    if (!value?.uses) return value;
    const uses = Object.fromEntries(
      Object.entries(value.uses).flatMap(([reader, use]) => {
        try {
          return [[convert(reader), use] as const];
        } catch (error) {
          if (error instanceof NoSuchBot) return [];
          throw error;
        }
      }),
    );
    return { ...value, uses };
  }
  return {
    holder: step.holder === null ? null : convert(step.holder),
    before: text(step.before),
    after: text(step.after),
  };
}

/** Records a change to the skill `name`; the entry's id undoes it. */
export async function recordSkill(
  db: Database,
  owner: HermesHub | BoundProfile,
  actor: Actor,
  name: string,
  change: skillWriting.SkillStep,
  undoes: string | null = null,
): Promise<string> {
  const step = mapStep(change, (profile) => {
    if (!("botId" in owner)) return botIdOf(owner, profile);
    if (owner.profile.name !== profile) throw new BindingError("mismatch");
    return owner.botId;
  });
  if ("botId" in owner && step.holder !== owner.botId) throw new BindingError("mismatch");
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
 * {@link NotUndoable} once the skill changed since, or its Bot is gone. `on` holds a caller who
 * manages one Bot to that Bot's own skills; `company` adds the company's.
 */
export async function undoSkill(
  source: CompanySource,
  actor: CallerActor,
  id: string,
  on?: { botId: string; company: boolean },
): Promise<boolean> {
  const { db } = source;
  const [entry] = await db.select().from(auditEntry).where(eq(auditEntry.id, id)).limit(1);
  if (!entry) throw new EntryNotFound(id);
  if (entry.subject !== SKILL) return false;
  const { botId, skill } = skillOf(entry.subjectId);
  if (on && !botId && !on.company) throw new ORPCError("FORBIDDEN");
  if (![...(await latestOf(db, [entry])).values()].includes(id)) throw new NotUndoable(id);
  if (on && botId && botId !== on.botId) throw new NotUndoable(id);
  try {
    if (botId) {
      const target = await locateProfile(source, botId);
      const step = mapStep(skillStep(entry), (reader) => {
        if (reader !== botId) throw new NotUndoable(id);
        return target.bot.profile.name;
      });
      const action = skillAction.parse({ op: "undo", name: skill, step, actor: actor.kind });
      if (action.op !== "undo") throw new NotUndoable(id);
      const back = await runSkillAction(source, botId, action);
      await recordSkill(db, target.bot, actor, skill, back.step, id);
    } else {
      const hub = await source.hermes();
      const step = mapStep(skillStep(entry), (id) => profileName(hub, id));
      if (actor.kind === "bot" && step.after) {
        const reader = await skillWriting.readerOf(hub, skill);
        if ((await skillWriting.readSkill(hub, reader, skill)).skill.locked)
          throw new NotUndoable(id);
      }
      await changeKnowledge(source, async () => {
        const back = await skillWriting.undoSkillStep(hub, skill, step);
        await recordSkill(db, hub, actor, skill, back, id);
      });
    }
  } catch (error) {
    if (
      (error instanceof ORPCError && error.code === "NOT_UNDOABLE") ||
      (error instanceof BindingError &&
        (error.reason === "unknown" || error.reason === "removed")) ||
      error instanceof NoSuchBot ||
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
  }
  return true;
}

const BY = { agent: "bot", curator: "review", user: "person" } as const;

/**
 * The newest changes to the skills a Bot has: what it and its background review learned, from
 * Hermes's ledger, and what was written through Novogent, its own skills' and the company's.
 * `company` says whether the caller may undo the company's.
 */
export async function recentSkillChanges(
  source: CompanySource,
  botId: string,
  limit: number,
  company: boolean,
): Promise<SkillChange[]> {
  const { db } = source;
  const [ledger, written, list] = await Promise.all([
    runSkillAction(source, botId, { op: "ledger", limit }),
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
    runSkillAction(source, botId, { op: "list" }),
  ]);
  const shared = new Set(
    list.skills.filter((item) => item.origin === "company").map((item) => item.name),
  );
  const present = new Set(list.skills.map((item) => item.name));
  const learned = ledger.changes.map((row) => ({ ...row, at: new Date(row.at) }));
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
    .map(({ id, at, actor, kind, skill, gone, undoable }) => ({
      id,
      at,
      by: BY[actor],
      kind,
      skill,
      // Hermes would write a skill that became the company's back into the Bot's own profile.
      // It takes a removal back only while the name is free, and any other change only on a skill
      // that is there.
      undoable: undoable && !shared.has(skill) && present.has(skill) !== gone,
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
        (holder ? !shared.has(skill) : company),
    };
  });
  return [...fromLedger, ...fromLog]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, limit);
}
