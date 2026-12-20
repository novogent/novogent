import type { auditEntry } from "@novogent/db/schema/company";
import type { skillWriting } from "@novogent/hermes";
import { z } from "zod";

/** The audit subject of a change to a skill. */
export const SKILL = "skill";

/** Both ends of a change as the log keeps them, and what brings a removed skill's files back. */
export const skillTextSchema = z.object({
  content: z.string(),
  files: z.record(z.string(), z.string().nullable()).optional(),
  back: z.union([z.object({ ledger: z.string() }), z.object({ trash: z.string() })]).optional(),
  uses: z.record(z.string(), z.enum(["off", "needed", "always"])).optional(),
});

/** A skill's record id: the Bot whose it is, empty for the company's, and its name. */
export const skillRecordId = (holder: string | null, name: string): string =>
  `${holder ?? ""}:${name}`;

/** The Bot whose skill a record is, null for the company's, and the skill's name. */
export function skillOf(subjectId: string): { botId: string | null; skill: string } {
  const cut = subjectId.indexOf(":");
  return { botId: subjectId.slice(0, cut) || null, skill: subjectId.slice(cut + 1) };
}

type Entry = Pick<typeof auditEntry.$inferSelect, "subjectId" | "before" | "after">;

/** The change a record holds. */
export function skillStep(entry: Entry): skillWriting.SkillStep {
  const text = (value: unknown) => skillTextSchema.nullable().catch(null).parse(value);
  return {
    holder: skillOf(entry.subjectId).botId,
    before: text(entry.before),
    after: text(entry.after),
  };
}

/** What a recorded change did to the skill. */
export function skillKind(entry: Entry): "created" | "changed" | "removed" {
  const { before, after } = skillStep(entry);
  if (!before) return "created";
  return after ? "changed" : "removed";
}

/** Whether the record holds what an undo needs: a removed skill comes back only from its files. */
export function skillReturns(entry: Entry): boolean {
  const { before, after } = skillStep(entry);
  return after !== null || before?.back !== undefined;
}
