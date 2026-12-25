import type { Database } from "@novogent/db";
import { bringOverDraft, bringOverKept } from "@novogent/db/schema/memory-notes";
import { MemoryUnavailable } from "@novogent/memory";
import { call, ORPCError } from "@orpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import type { Context } from "../context";
import { personProcedure, signedInProcedure } from "../index";
import { memoryOf } from "../memory/runtime";
import {
  BROUGHT_DRAFT_MS,
  type BroughtCounts,
  broughtKeptSchema,
  broughtKnownInputSchema,
  broughtKnownSchema,
  type BroughtLeft,
  broughtLineSchema,
  bringOverStateSchema,
  hidesSecret,
  keepBroughtInputSchema,
  type KeptPart,
  keptPartSchema,
  plainLine,
  sortBroughtInputSchema,
} from "../schemas/bring-over";
import { abilitiesRouter } from "./abilities";
import { memoryRouter } from "./memory";
import { routinesRouter } from "./routines";
import { rulesRouter } from "./rules";

// What a person brings over from another assistant. Each part goes through the procedure that owns
// it, so its rights, limits and records hold; this keeps only the draft and what one undo needs.

const partsSchema = z.array(keptPartSchema).catch([]);

async function readKept(db: Database, userId: string) {
  const [row] = await db.select().from(bringOverKept).where(eq(bringOverKept.userId, userId));
  return row ? { at: row.at.getTime(), parts: partsSchema.parse(row.parts) } : null;
}

async function writeKept(db: Database, userId: string, parts: KeptPart[]): Promise<void> {
  if (parts.length === 0) {
    await db.delete(bringOverKept).where(eq(bringOverKept.userId, userId));
    return;
  }
  const at = new Date();
  await db
    .insert(bringOverKept)
    .values({ userId, parts, at })
    .onConflictDoUpdate({ target: bringOverKept.userId, set: { parts, at } });
}

/** Drops the draft made at `at`; one a Bot sorted since is unread and stays. */
const dropDraft = (db: Database, userId: string, at: number) =>
  db
    .delete(bringOverDraft)
    .where(and(eq(bringOverDraft.userId, userId), eq(bringOverDraft.at, new Date(at))));

function countsOf(parts: readonly KeptPart[]): BroughtCounts {
  const counts: BroughtCounts = { facts: 0, styles: 0, skills: 0, routines: 0 };
  for (const part of parts)
    if (part.kind === "rule") counts[part.of] += part.count;
    else counts[`${part.kind}s`]++;
  return counts;
}

const codeOf = (error: unknown) => (error instanceof ORPCError ? String(error.code) : null);

/** For the log, which never holds what the person brought. */
const nameOf = (error: unknown) =>
  codeOf(error) ?? (error instanceof Error ? error.name : typeof error);

const WHY: Record<string, BroughtLeft> = {
  SERVICE_UNAVAILABLE: "memory",
  RULES_FULL: "full",
  SKILL_TAKEN: "taken",
  SKILL_REFUSED: "refused",
  ROUTINE_REFUSED: "refused",
  FORBIDDEN: "rights",
  NOT_FOUND: "rights",
};

/** What an undo meets where the part changed or went since, or is no longer the person's to change. */
const SETTLED = new Set([
  "CHANGE_NOT_UNDOABLE",
  "CONFLICT",
  "FORBIDDEN",
  "NOT_FOUND",
  "NOT_UNDOABLE",
]);

/** The rule's text: a line as it is, several as a list. */
const listed = (lines: readonly string[]) =>
  lines.length === 1 ? (lines[0] ?? "") : lines.map((line) => `- ${line}`).join("\n");

/** Every line of the person's own rules and guides, by its plain form. */
async function ownRuleLines(context: Context): Promise<Map<string, string>> {
  const { rules } = await call(rulesRouter.list, undefined, { context });
  const found = new Map<string, string>();
  for (const rule of rules) {
    if (rule.scope !== "person") continue;
    const text = rule.text ?? (await call(rulesRouter.get, { id: rule.id }, { context })).text;
    for (const line of (text ?? "").split("\n"))
      if (line.trim()) found.set(plainLine(line), line.replace(/^\s*[-*•]\s*/, "").trim());
  }
  return found;
}

/** Takes one part back; false when it changed since and stays as it is. */
async function takeBack(context: Context, part: KeptPart): Promise<boolean> {
  try {
    switch (part.kind) {
      case "fact":
        await call(memoryRouter.undoChange, { id: part.change }, { context });
        return true;
      case "rule":
        await call(rulesRouter.remove, { id: part.id, updatedAt: part.updatedAt }, { context });
        return true;
      case "skill":
        await call(
          abilitiesRouter.undoSkillChange,
          { botId: part.botId, id: part.undo },
          { context },
        );
        return true;
      case "routine": {
        const { botId, routineId } = part;
        const { routines } = await call(routinesRouter.list, { botId }, { context });
        const routine = routines.find((each) => each.id === routineId);
        // One the person turned on is their routine now.
        if (!routine || routine.status !== "paused") return false;
        await call(routinesRouter.remove, { botId, routineId }, { context });
        return true;
      }
    }
  } catch (error) {
    if (SETTLED.has(codeOf(error) ?? "")) return false;
    throw error;
  }
}

export const bringOverRouter = {
  /** What a Bot sorted for the person and waits for their word, and their newest import. */
  state: personProcedure
    .output(bringOverStateSchema)
    .handler(async ({ context: { db, access, person } }) => {
      const [draft] = await db
        .select()
        .from(bringOverDraft)
        .where(eq(bringOverDraft.userId, person.id));
      const lines = z.array(broughtLineSchema).safeParse(draft?.lines);
      const waits = draft && draft.at.getTime() > Date.now() - BROUGHT_DRAFT_MS && lines.success;
      if (draft && !waits) await dropDraft(db, person.id, draft.at.getTime());
      const kept = await readKept(db, person.id);
      return {
        draft: waits
          ? {
              botId: access.may(draft.botId, "see") ? draft.botId : null,
              lines: lines.data,
              at: draft.at.getTime(),
            }
          : null,
        last: kept && { at: kept.at, counts: countsOf(kept.parts) },
      };
    }),

  /**
   * Puts what a Bot sorted out of another assistant's answer on the person's Bring over page. It is
   * remembered or followed only once the person keeps it there. Lines with a key, a password or a
   * card number are left out and counted.
   */
  sort: personProcedure
    .input(sortBroughtInputSchema)
    .output(z.object({ page: z.literal("/bring-over"), leftOut: z.number() }))
    .handler(async ({ context: { db, bot, person }, input }) => {
      if (!bot)
        throw new ORPCError("FORBIDDEN", { message: "A person ticks the lines on the page." });
      const lines = input.lines.filter((line) => !hidesSecret(line));
      const draft = { botId: bot.profile, lines, at: new Date() };
      if (lines.length > 0)
        await db
          .insert(bringOverDraft)
          .values({ userId: person.id, ...draft })
          .onConflictDoUpdate({ target: bringOverDraft.userId, set: draft });
      return { page: "/bring-over" as const, leftOut: input.lines.length - lines.length };
    }),

  /** What the person's memory and rules hold already of the lines, before they keep them. */
  known: signedInProcedure
    .input(broughtKnownInputSchema)
    .output(broughtKnownSchema)
    .handler(async ({ context, input }) => {
      const [rules, memory] = await Promise.all([ownRuleLines(context), memoryOf(context)]);
      const said = (texts: string[]) => texts.map((text) => rules.get(plainLine(text)) ?? null);
      const facts = said(input.facts);
      const styles = said(input.styles);
      if (!memory || input.facts.length === 0) return { facts, styles };
      const near = await memory
        .nearest({ kind: "person", userId: context.session.user.id }, input.facts)
        .catch((error: unknown) => {
          // The list is worth more than its marks.
          if (error instanceof MemoryUnavailable) return [];
          throw error;
        });
      return { facts: facts.map((known, index) => known ?? near[index] ?? null), styles };
    }),

  /**
   * Keeps the lines the person ticked: facts in their own memory, or in a guide only they have while
   * the company's memory is off; how they want work done as one working rule of theirs; ways of
   * doing a job as skills and repeating work as paused routines of the Bot. A line that could not
   * be kept is named with its reason, and the others stay kept.
   */
  keep: signedInProcedure
    .input(keepBroughtInputSchema)
    .output(broughtKeptSchema)
    .handler(async ({ context, input, signal }) => {
      const { db } = context;
      const userId = context.session.user.id;
      const { botId, names } = input;
      const parts = input.more ? ((await readKept(db, userId))?.parts ?? []) : [];
      const left: { index: number; why: BroughtLeft }[] = [];
      const lines = input.lines.map((line, index) => ({ line, index }));
      const leave = (indexes: number[], error: unknown) => {
        const code = codeOf(error);
        const why = (code !== null && WHY[code]) || "failed";
        // @allow-console: the page says only that it failed, so the server's log keeps the cause.
        if (why === "failed") console.error("[bring-over] A line was not kept.", nameOf(error));
        left.push(...indexes.map((index) => ({ index, why })));
        return why;
      };
      // The row is written after each part, so a stop halfway leaves nothing without its undo.
      const kept = async (part: KeptPart) => {
        parts.push(part);
        await writeKept(db, userId, parts);
      };
      const asRule = async (
        of: "facts" | "styles",
        rule: { title: string; readWhen?: string },
        held: { text: string; index: number }[],
      ) => {
        if (held.length === 0) return;
        try {
          const text = listed(held.map((each) => each.text));
          const { id } = await call(rulesRouter.save, { ...rule, text }, { context });
          const { updatedAt } = await call(rulesRouter.get, { id }, { context });
          await kept({ kind: "rule", id, updatedAt, of, count: held.length });
        } catch (error) {
          leave(
            held.map(({ index }) => index),
            // A text past the longest one a rule may have never reaches the desk.
            codeOf(error) === "BAD_REQUEST" ? new ORPCError("RULES_FULL") : error,
          );
        }
      };

      const of = (kind: "fact" | "style") =>
        lines.flatMap(({ line, index }) =>
          line.kind === kind ? [{ text: line.text, index }] : [],
        );
      const facts = of("fact");
      if (await memoryOf(context)) {
        for (const [position, { text, index }] of facts.entries())
          try {
            const memory = `person:${userId}`;
            const { change } = await call(
              memoryRouter.saveFact,
              { memory, text },
              { context, ...(signal ? { signal } : {}) },
            );
            await kept({ kind: "fact", change });
          } catch (error) {
            if (leave([index], error) !== "memory") continue;
            // A memory that does not answer keeps none of the rest either.
            leave(
              facts.slice(position + 1).map((each) => each.index),
              error,
            );
            break;
          }
      } else await asRule("facts", { title: names.facts, readWhen: names.factsWhen }, facts);
      await asRule("styles", { title: names.styles }, of("style"));

      for (const { line, index } of lines) {
        if (line.kind !== "skill" && line.kind !== "routine") continue;
        try {
          if (!botId) throw new ORPCError("FORBIDDEN");
          if (line.kind === "skill") {
            const { kind: _, ...skill } = line;
            const { undo } = await call(
              abilitiesRouter.createSkill,
              { botId, ...skill },
              { context },
            );
            await kept({ kind: "skill", botId, undo });
            continue;
          }
          const { name, when, instruction } = line;
          const { id: routineId } = await call(
            routinesRouter.create,
            { botId, name, when, from: { kind: "own", instruction } },
            { context },
          );
          // Recorded first: one that cannot be paused is still taken away below.
          await kept({ kind: "routine", botId, routineId });
          try {
            await call(routinesRouter.setOn, { botId, routineId, on: false }, { context });
          } catch (error) {
            await call(routinesRouter.remove, { botId, routineId }, { context });
            parts.pop();
            await writeKept(db, userId, parts);
            throw error;
          }
        } catch (error) {
          leave([index], error);
        }
      }
      if (left.length === 0 && input.draft !== undefined) await dropDraft(db, userId, input.draft);
      return { counts: countsOf(parts), left };
    }),

  /**
   * Takes back everything the newest import added. What changed since stays and is counted; what
   * could not be reached stays in the import, so the undo can be pressed again.
   */
  undo: signedInProcedure
    .output(z.object({ changed: z.number(), waiting: z.number() }))
    .errors({ NOTHING_KEPT: { status: 409 } })
    .handler(async ({ context, errors }) => {
      const { db } = context;
      const userId = context.session.user.id;
      const kept = await readKept(db, userId);
      if (!kept) throw errors.NOTHING_KEPT();
      const waiting: KeptPart[] = [];
      let changed = 0;
      for (const part of kept.parts.toReversed())
        try {
          if (!(await takeBack(context, part))) changed++;
        } catch (error) {
          // @allow-console: the page says only that it failed, so the server's log keeps the cause.
          console.error("[bring-over] A part was not taken back.", nameOf(error));
          waiting.unshift(part);
        }
      await writeKept(db, userId, waiting);
      return { changed, waiting: waiting.length };
    }),

  /** Drops what a Bot sorted, without keeping any of it. */
  leave: signedInProcedure
    .input(z.object({ draft: z.number() }))
    .output(z.object({ left: z.literal(true) }))
    .handler(async ({ context, input }) => {
      await dropDraft(context.db, context.session.user.id, input.draft);
      return { left: true as const };
    }),
};
