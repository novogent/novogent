import {
  HermesApiError,
  NoSuchBot,
  skills,
  skillCache,
  skillWriting,
  type HermesHub,
} from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import {
  newSkillNameSchema,
  skillChangeSchema,
  skillDetailSchema,
  skillFilePathSchema,
  skillNameSchema,
  skillSavedSchema,
  skillSchema,
  skillUseSchema,
  skillWrittenSchema,
  SKILL_DESCRIPTION_MAX,
  type SkillOrigin,
} from "../schemas/abilities";
import { profileNameSchema } from "../schemas/bots";
import { skillTextSchema } from "./skill-records";

const actor = z.enum(["person", "bot"]);
const name = skillNameSchema;
const ledgerId = skillChangeSchema.shape.id;
// A profile can restore only its own ledger entries. The company's trash stays on the primary.
const text = skillTextSchema.strict().extend({
  files: z.record(skillFilePathSchema, z.string().nullable()).optional(),
  uses: z.record(profileNameSchema, skillUseSchema).optional(),
  back: z.strictObject({ ledger: ledgerId }).optional(),
});
const step = z.strictObject({
  holder: profileNameSchema,
  before: text.nullable(),
  after: text.nullable(),
});

export const skillAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("list") }),
  z.strictObject({ op: z.literal("reader"), name }),
  z.strictObject({ op: z.literal("promotion"), name, actor }),
  z.strictObject({
    op: z.literal("retire"),
    name,
    actor,
    version: z.string().regex(/^[0-9a-f]{16}$/),
  }),
  z.strictObject({ op: z.literal("read"), name }),
  z.strictObject({ op: z.literal("file"), name, path: skillFilePathSchema }),
  z.strictObject({ op: z.literal("use"), name, use: skillUseSchema }),
  skillWrittenSchema.strict().extend({ op: z.literal("create"), name: newSkillNameSchema }),
  skillSavedSchema.strict().extend({ op: z.literal("save"), name, actor }),
  z.strictObject({ op: z.literal("remove"), name, actor }),
  z.strictObject({ op: z.literal("undo"), name, step, actor }),
  z.strictObject({ op: z.literal("ledger"), limit: z.int().positive() }),
  z.strictObject({ op: z.literal("rollback"), id: ledgerId, actor }),
]);
export type SkillAction = z.infer<typeof skillAction>;

const change = z.strictObject({
  ...skillChangeSchema.pick({ id: true, kind: true, skill: true, undoable: true }).shape,
  at: z.int(),
  actor: z.enum(["agent", "curator", "user"]),
  gone: z.boolean(),
  restores: z.string().nullable(),
});
export const skillResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("list"), skills: z.array(skillSchema.strict()) }),
  z.strictObject({ op: z.literal("reader"), use: skillUseSchema, other: z.boolean() }),
  z.strictObject({
    op: z.literal("promotion"),
    bundle: skillCache.skillBundle,
    use: skillUseSchema,
  }),
  z.strictObject({ op: z.literal("retire") }),
  z.strictObject({
    op: z.literal("read"),
    // Another machine answers this too: the version it names must be that of the text it shows.
    detail: skillDetailSchema
      .strict()
      .refine(
        ({ content, files, version }) => skillWriting.skillVersion(content, files) === version,
      ),
  }),
  z.strictObject({ op: z.literal("file"), content: z.string() }),
  z.strictObject({ op: z.literal("use"), use: skillUseSchema }),
  z.strictObject({ op: z.literal("create"), step }),
  z.strictObject({ op: z.literal("save"), step }),
  z.strictObject({ op: z.literal("remove"), step }),
  z.strictObject({ op: z.literal("undo"), step }),
  z.strictObject({ op: z.literal("ledger"), changes: z.array(change) }),
  z.strictObject({ op: z.literal("rollback") }),
]);
export type SkillResult = z.infer<typeof skillResult>;

function originOf(skill: skills.HermesSkill): SkillOrigin {
  switch (skill.provenance) {
    case "hub":
      return "installed";
    case "bundled":
      return "builtIn";
    case "external":
      return "company";
    case "agent":
      if (skill.author === "agent") return "learned";
      if (skill.author === "learn") return "taught";
      return "made";
  }
}

function ownStep(profile: string, value: skillWriting.SkillStep) {
  const parsed = step.safeParse(value);
  if (!parsed.success || parsed.data.holder !== profile) throw new skillWriting.SkillFixed();
  for (const end of [parsed.data.before, parsed.data.after]) {
    if (Object.keys(end?.uses ?? {}).some((reader) => reader !== profile))
      throw new skillWriting.SkillFixed();
  }
  return parsed.data;
}

/** Only this profile's private ledger entries can be rolled back here. */
async function ledgerEntry(hub: HermesHub, profile: string, id: string) {
  const changes = await skills.skillChanges(hub, profile, Number.MAX_SAFE_INTEGER);
  const entry = changes.find((row) => row.id === id);
  if (!entry?.undoable || (await skillWriting.companySkillNames(hub)).has(entry.skill))
    throw new skillWriting.SkillChanged();
  return entry;
}

async function editable(hub: HermesHub, profile: string, name: string, who: "person" | "bot") {
  const current = await skillWriting.readSkill(hub, profile, name);
  if (current.place !== "own" || (who === "bot" && current.skill.locked))
    throw new skillWriting.SkillFixed();
  return current;
}

function refusal(error: unknown) {
  if (
    error instanceof skills.SkillUnknown ||
    error instanceof NoSuchBot ||
    (error instanceof HermesApiError && error.status === 404)
  )
    return "NOT_FOUND";
  if (error instanceof skillWriting.SkillTaken) return "SKILL_TAKEN";
  if (error instanceof skillWriting.SkillFixed) return "SKILL_FIXED";
  if (error instanceof skillWriting.SkillChanged) return "SKILL_CHANGED";
  if (error instanceof skillWriting.SkillRefused) return "SKILL_REFUSED";
  return null;
}

export async function executeSkill(
  hub: HermesHub,
  profile: string,
  action: SkillAction,
): Promise<SkillResult> {
  const { op } = action;
  try {
    switch (op) {
      case "reader": {
        const place = await skillWriting.readsUnder(hub, profile, action.name);
        return {
          op,
          other: place === "other",
          use:
            place === "company" ? await skills.readSkillUse(hub.api, profile, action.name) : "off",
        };
      }
      case "promotion": {
        const current = await editable(hub, profile, action.name, action.actor);
        const bundle = await skillCache.readBundle(current.path, action.name);
        if (bundle.version !== current.version) throw new skillWriting.SkillChanged();
        return { op, bundle, use: current.skill.use };
      }
      case "retire":
        await skillWriting.removeSkill(hub, profile, action.name, {
          place: "own",
          actor: action.actor,
          version: action.version,
        });
        return { op };
      case "list": {
        const found = await skills.listSkills(hub.api, profile);
        return {
          op,
          skills: found.map((skill) => ({
            name: skill.name,
            category: skill.category,
            description: skill.description,
            use: skill.use,
            origin: originOf(skill),
            uses: Math.round(skill.uses),
            locked: skill.locked,
          })),
        };
      }
      case "read": {
        const { content, files, version, place } = await skillWriting.readSkill(
          hub,
          profile,
          action.name,
        );
        return {
          op,
          detail: {
            name: action.name,
            content,
            description: skillWriting.skillDescription(content),
            files,
            version,
            place,
          },
        };
      }
      case "file":
        return {
          op,
          content: await skillWriting.readSkillText(hub, profile, action.name, action.path),
        };
      case "use":
        await skills.setSkillUse(hub, profile, action.name, action.use);
        return { op, use: action.use };
      case "create": {
        const made = await skillWriting.createSkill(hub, profile, action, "own");
        return { op, step: ownStep(profile, made) };
      }
      case "save": {
        if (action.description.length > SKILL_DESCRIPTION_MAX) {
          const current = await editable(hub, profile, action.name, action.actor);
          if (action.description !== skillWriting.skillDescription(current.content))
            throw new ORPCError("BAD_REQUEST", {
              message: `A description is at most ${SKILL_DESCRIPTION_MAX} characters.`,
            });
        }
        const saved = await skillWriting.saveSkill(hub, profile, action, {
          place: "own",
          actor: action.actor,
        });
        return { op, step: ownStep(profile, saved) };
      }
      case "remove": {
        const removed = await skillWriting.removeSkill(hub, profile, action.name, {
          place: "own",
          actor: action.actor,
        });
        return { op, step: ownStep(profile, removed) };
      }
      case "undo": {
        const original = ownStep(profile, action.step);
        if (original.after) await editable(hub, profile, action.name, action.actor);
        else {
          const id = original.before?.back?.ledger;
          if (!id) throw new skillWriting.SkillChanged();
          const entry = await ledgerEntry(hub, profile, id);
          if (entry.skill !== action.name || entry.kind !== "removed")
            throw new skillWriting.SkillChanged();
        }
        const undone = await skillWriting.undoSkillStep(hub, action.name, original);
        return { op, step: ownStep(profile, undone) };
      }
      case "ledger": {
        const rows = await skills.skillChanges(hub, profile, action.limit);
        return { op, changes: rows.map((row) => ({ ...row, at: row.at.getTime() })) };
      }
      case "rollback": {
        const entry = await ledgerEntry(hub, profile, action.id);
        if (!entry.gone) await editable(hub, profile, entry.skill, action.actor);
        else if (
          (await skills.listSkills(hub.api, profile)).some((row) => row.name === entry.skill)
        )
          throw new skillWriting.SkillTaken();
        await skills.undoSkillChange(hub, profile, entry.id);
        return { op };
      }
    }
  } catch (error) {
    if (error instanceof ORPCError) throw error;
    // Hermes and its curator can quote paths and submitted text in their refusal.
    const code = refusal(error);
    if (!code)
      throw new ORPCError(error instanceof HermesApiError ? "BAD_GATEWAY" : "SERVICE_UNAVAILABLE");
    if (op === "undo" || op === "rollback") throw new ORPCError("NOT_UNDOABLE", { status: 409 });
    if (code === "NOT_FOUND") throw new ORPCError(code);
    throw new ORPCError(code, { status: code === "SKILL_REFUSED" ? 422 : 409 });
  }
}
