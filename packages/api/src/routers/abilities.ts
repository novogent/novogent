import { createHash } from "node:crypto";

import type { Actor } from "@novogent/db/audit";
import { skills, skillWriting, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { EntryNotFound, NotUndoable } from "../company/audit";
import { activeBinding } from "../company/bindings";
import { runSkillAction } from "../company/ability-dispatch";
import { canonicalSkill, changeUse, readersFor, shareWith } from "../company/skill-sharing";
import { changeKnowledge, publishCompany } from "../company/delivery";
import type { CompanySource } from "../company/installations";
import { locateProfile } from "../company/profile-dispatch";
import { recentSkillChanges, recordSkill, undoSkill } from "../company/skills";

import type { Person } from "../context";
import { protectedProcedure, superadminProcedure } from "../index";
import {
  newSkillNameSchema,
  skillChangeSchema,
  skillDetailSchema,
  skillFilePathSchema,
  skillNameSchema,
  skillReadersSchema,
  skillSavedSchema,
  skillSchema,
  skillUseSchema,
  skillWrittenSchema,
  SKILL_DESCRIPTION_MAX,
} from "../schemas/abilities";
import { botIdSchema } from "../schemas/bots";
import { abilityToolsRouter } from "./ability-tools";
export { SET_UP_WITH } from "./ability-tools";

// Skills and toolsets are switched in the Bot's own profile config (`skills.disabled`,
// `skills.auto_load`, `platform_toolsets.cli`), so whoever manages a Bot switches its skills. A
// toolset is an owner's. A skill is a Bot's instructions, so whoever manages the Bot writes its own
// ones, and the change log undoes it; its scripts run with the Bot's own access, which its
// instructions already reach through the Bot's terminal, and Hermes scans each file it writes.
// A company skill is the instructions of every Bot that reads it, so only an owner writes, changes,
// removes or restores one; a Bot's manager turns it on or off for that Bot.
// Installing one from the hub downloads third-party code, so it is an owner's, after Hermes's own
// scan, and never when the scan blocks it; so is turning on for other Bots an installed one or one
// of another machine's Bot.
// Plugins run their own code on the machine with the Bot's access, so installing one and turning
// one on or off are an owner's; whoever manages the Bot may look.

const botInput = z.object({ botId: botIdSchema });
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

const SKILL_CHANGES_SHOWN = 8;

const skillErrors = {
  /** There is a skill of this name already, here or with a Bot it was to be turned on for. */
  SKILL_TAKEN: { status: 409 },
  /** Built in, installed, locked or from a folder a person set. */
  SKILL_FIXED: { status: 409 },
  /** Someone changed it since the caller read it. */
  SKILL_CHANGED: { status: 409 },
  /** Hermes did not take it; the message is its reason. */
  SKILL_REFUSED: { status: 422 },
} as const;

type SkillErrors = {
  [Code in keyof typeof skillErrors]: (options?: { message?: string }) => Error;
};

function onSkill<T>(errors: SkillErrors, change: () => Promise<T>) {
  return change().catch((error: unknown) => {
    if (error instanceof skills.SkillUnknown) throw new ORPCError("NOT_FOUND");
    if (error instanceof skillWriting.SkillTaken) throw errors.SKILL_TAKEN();
    if (error instanceof skillWriting.SkillFixed) throw errors.SKILL_FIXED();
    if (error instanceof skillWriting.SkillChanged) throw errors.SKILL_CHANGED();
    if (error instanceof skillWriting.SkillRefused)
      throw errors.SKILL_REFUSED({ message: error.message });
    throw error;
  });
}

/** The Bot's profile and its skill as it is now, to change it. */
async function skillToChange(context: CompanySource, botId: string, name: string) {
  const target = await locateProfile(context, botId);
  const { detail } = await runSkillAction(context, botId, { op: "read", name });
  return { bot: target.bot, detail };
}

type Caller = CompanySource & {
  actor: Exclude<Actor, { kind: "system" }>;
  person: Person | null;
};

/** Whether the caller may write what every Bot reads: an owner, or a Bot in an owner's turn. */
const writesForCompany = ({ person }: Pick<Caller, "person">) => person?.superadmin === true;

/** Writes a company skill, for every Bot that uses it, as an owner, and records the change. */
function changeCompanySkill(
  context: Caller,
  { name, version }: { name: string; version: string },
  write: (
    hub: HermesHub,
    profile: string,
    guard: { place: "company"; actor: "bot" | "person"; version: string },
  ) => Promise<skillWriting.SkillStep>,
) {
  if (!writesForCompany(context)) throw new ORPCError("FORBIDDEN");
  return changeKnowledge(context, async () => {
    const { hub, profile } = await canonicalSkill(context, name, version);
    const { actor } = context;
    const step = await write(hub, profile, { place: "company", actor: actor.kind, version });
    return { step, undo: await recordSkill(context.db, hub, actor, name, step) };
  });
}

export const abilitiesRouter = {
  ...abilityToolsRouter,
  /** The Bot's know-how: every skill its profile can load, on or off. */
  skills: protectedProcedure
    .input(botInput)
    .output(z.array(skillSchema))
    .handler(
      async ({ context, input, signal }) =>
        (await runSkillAction(context, input.botId, { op: "list" }, signal)).skills,
    ),

  /** One skill's document, where it lives and the version a change to it names. */
  skill: protectedProcedure
    .input(botInput.extend({ name: skillNameSchema }))
    .output(skillDetailSchema)
    .errors(skillErrors)
    .handler(
      async ({ context, input, signal }) =>
        (await runSkillAction(context, input.botId, { op: "read", name: input.name }, signal))
          .detail,
    ),

  /**
   * The text of one file beside a skill's SKILL.md, by its path in the skill. `version` is the one
   * `abilities.skill` gave, so the file and the text belong to the same skill, which `shareSkill`
   * takes by that version.
   */
  skillFile: protectedProcedure
    .input(
      botInput.extend({
        name: skillNameSchema,
        version: skillSavedSchema.shape.version,
        path: skillFilePathSchema,
      }),
    )
    .output(z.object({ path: z.string(), content: z.string() }))
    .errors(skillErrors)
    .handler(({ context, input, errors, signal }) =>
      onSkill(errors, async () => {
        const { path, name, version, botId } = input;
        const { detail } = await runSkillAction(context, botId, { op: "read", name }, signal);
        if (detail.version !== version) throw new skillWriting.SkillChanged(name);
        const { content } = await runSkillAction(
          context,
          botId,
          { op: "file", name, path },
          signal,
        );
        // Another machine may answer this: the text must be the one the version names. Reading a
        // file as text drops a byte order mark, which its digest covers.
        const digest = detail.files.find((file) => file.path === path)?.digest;
        if (![content, `\ufeff${content}`].some((text) => sha256(text) === digest))
          throw new skillWriting.SkillChanged(name);
        return { path, content };
      }),
    ),

  /** Sets when this Bot uses one of its skills, from its next turn; other Bots keep theirs. */
  setSkill: protectedProcedure
    .input(botInput.extend({ name: skillNameSchema, use: skillUseSchema }))
    .output(z.object({ use: skillUseSchema }))
    .errors(skillErrors)
    .handler(({ context, input, errors }) =>
      onSkill(errors, () => changeUse(context, input.botId, input.name, input.use)),
    ),

  /**
   * Writes a new skill into this Bot, with the files beside its SKILL.md. The description says when
   * to use it and is all the Bot sees until it opens the skill. On the Bot that runs the company's
   * reviews it becomes every Bot's, so only an owner writes one there.
   */
  createSkill: protectedProcedure
    .input(botInput.extend({ name: newSkillNameSchema, ...skillWrittenSchema.shape }))
    .output(z.object({ undo: z.string(), company: z.boolean() }))
    .errors(skillErrors)
    .handler(({ context, input, errors }) =>
      onSkill(errors, async () => {
        const { botId, ...written } = input;
        const target = await locateProfile(context, botId);
        if ((await activeBinding(context.db, botId)).primary && target.kind === "local") {
          const step = await skillWriting.createSkill(
            target.hub,
            target.bot.profile.name,
            written,
            writesForCompany(context) ? undefined : "own",
          );
          await target.verify();
          const undo = await recordSkill(context.db, target.hub, context.actor, input.name, step);
          if (step.holder === null) await publishCompany(context);
          return { undo, company: step.holder === null };
        }
        const { step } = await runSkillAction(context, botId, { op: "create", ...written });
        return {
          undo: await recordSkill(context.db, target.bot, context.actor, input.name, step),
          company: false,
        };
      }),
    ),

  /**
   * Changes a skill's description and text, and writes or removes files beside its SKILL.md.
   * `version` is the one `abilities.skill` gave. A company skill changes for every Bot that uses it,
   * and only an owner changes one.
   */
  saveSkill: protectedProcedure
    .input(botInput.extend({ name: skillNameSchema, ...skillSavedSchema.shape }))
    .output(z.object({ undo: z.string() }))
    .errors(skillErrors)
    .handler(({ context, input, errors }) =>
      onSkill(errors, async () => {
        const { botId, ...written } = input;
        const { bot, detail } = await skillToChange(context, botId, input.name);
        if (
          written.description !== detail.description &&
          written.description.length > SKILL_DESCRIPTION_MAX
        )
          throw new ORPCError("BAD_REQUEST");
        if (detail.place === "company") {
          const { undo } = await changeCompanySkill(context, detail, (hub, profile, guard) =>
            skillWriting.saveSkill(hub, profile, written, guard),
          );
          return { undo };
        }
        const { actor } = context;
        const action = { op: "save" as const, actor: actor.kind, ...written };
        const { step } = await runSkillAction(context, botId, action);
        return { undo: await recordSkill(context.db, bot, actor, input.name, step) };
      }),
    ),

  /** Removes a skill from this Bot, or, for an owner, a company one from every Bot; `undo` brings it back. */
  removeSkill: protectedProcedure
    .input(botInput.extend({ name: skillNameSchema }))
    .output(z.object({ undo: z.string().nullable() }))
    .errors(skillErrors)
    .handler(({ context, input, errors }) =>
      onSkill(errors, async () => {
        const { botId, name } = input;
        const { bot, detail } = await skillToChange(context, botId, name);
        if (detail.place === "company") {
          const { step, undo } = await changeCompanySkill(context, detail, (hub, profile, guard) =>
            skillWriting.removeSkill(hub, profile, name, guard),
          );
          return { undo: step.before?.back ? undo : null };
        }
        const { actor } = context;
        const { step } = await runSkillAction(context, botId, {
          op: "remove",
          actor: actor.kind,
          name,
        });
        const undo = await recordSkill(context.db, bot, actor, name, step);
        return { undo: step.before?.back ? undo : null };
      }),
    ),

  /**
   * When each other Bot uses this Bot's skill, and whether a Bot made later starts with it on; null
   * for a skill that cannot be turned on for others.
   */
  skillReaders: protectedProcedure
    .input(botInput.extend({ name: skillNameSchema }))
    .output(skillReadersSchema.nullable())
    .errors(skillErrors)
    .handler(({ context, input, errors }) =>
      onSkill(errors, async () => {
        const found = await readersFor(context, input.botId, input.name);
        return found && { ...found, bots: found.bots.filter(({ id }) => context.access.sees(id)) };
      }),
    ),

  /**
   * Turns this Bot's skill on for other Bots too. It stays one skill: from then on it is the
   * company's, a change to it reaches every Bot that uses it, and `setSkill` turns it off for one.
   * `version` is the one `abilities.skill` gave: a skill that changed since it was read is refused.
   */
  shareSkill: protectedProcedure
    .input(
      botInput.extend({
        name: skillNameSchema,
        version: skillSavedSchema.shape.version,
        with: z.array(botIdSchema).min(1).max(200),
      }),
    )
    .output(z.object({ shared: z.literal(true) }))
    .errors(skillErrors)
    .handler(({ context, input, errors }) =>
      onSkill(errors, () => shareWith(context, context.actor, writesForCompany(context), input)),
    ),

  /** Whether a Bot made from now on starts with a company skill on. */
  setSkillForNewBots: superadminProcedure
    .input(botInput.extend({ name: skillNameSchema, on: z.boolean() }))
    .output(z.object({ on: z.boolean() }))
    .errors(skillErrors)
    .handler(({ context, input, errors }) =>
      onSkill(errors, async () => {
        const { name, botId, on } = input;
        const { detail } = await runSkillAction(context, botId, { op: "read", name });
        if (detail.place !== "company") throw new skillWriting.SkillFixed(name);
        await changeKnowledge(context, async () => {
          const { hub, profile } = await canonicalSkill(context, name, detail.version);
          await skillWriting.setSkillForNewBots(hub, profile, name, on);
        });
        return { on };
      }),
    ),

  /** The newest changes to the Bot's skills, by the Bot, its background review or a person. */
  skillChanges: protectedProcedure
    .input(botInput)
    .output(z.array(skillChangeSchema))
    .handler(({ context, input }) =>
      recentSkillChanges(context, input.botId, SKILL_CHANGES_SHOWN, writesForCompany(context)),
    ),

  /** Puts a skill back as it was before one change; a company one only for an owner. */
  undoSkillChange: protectedProcedure
    .input(botInput.extend({ id: skillChangeSchema.shape.id }))
    .output(z.object({ undone: z.literal(true) }))
    .errors({ NOT_UNDOABLE: { status: 409 } })
    .handler(async ({ context, input, errors }) => {
      const { botId, id } = input;
      await locateProfile(context, botId);
      const written = await undoSkill(context, context.actor, id, {
        botId,
        company: writesForCompany(context),
      }).catch((error: unknown) => {
        if (error instanceof EntryNotFound) return null;
        if (error instanceof NotUndoable) throw errors.NOT_UNDOABLE();
        throw error;
      });
      if (written === false) throw new ORPCError("NOT_FOUND");
      if (written === null)
        await runSkillAction(context, botId, { op: "rollback", id, actor: context.actor.kind });
      return { undone: true as const };
    }),
};
