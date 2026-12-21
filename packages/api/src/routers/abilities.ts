import {
  accounts,
  plugins,
  profiles,
  skills,
  skillWriting,
  toolsets,
  type HermesHub,
} from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { EntryNotFound, NotUndoable } from "../company/audit";
import { botIdOf, profileName } from "../company/identity";
import { recentSkillChanges, recordSkill, undoSkill } from "../company/skills";
import type { Context } from "../context";
import { protectedProcedure, superadminProcedure, type CallerActor } from "../index";
import {
  botPluginSchema,
  catalogPluginSchema,
  hubIdentifierSchema,
  hubScanSchema,
  hubSkillSchema,
  newSkillNameSchema,
  pluginNameSchema,
  skillChangeSchema,
  skillDetailSchema,
  skillFilePathSchema,
  skillNameSchema,
  skillReadersSchema,
  skillSavedSchema,
  skillSchema,
  skillUseSchema,
  skillWrittenSchema,
  toolFamilySchema,
  toolNameSchema,
  toolSetUpInputSchema,
  toolSetUpResultSchema,
  toolSetupSchema,
  SKILL_DESCRIPTION_MAX,
  type Skill,
  type SkillOrigin,
  type ToolSetup,
} from "../schemas/abilities";
import { botIdSchema } from "../schemas/bots";
import { secretRefusal } from "../schemas/secret";
import { fromHermes } from "./memory";

// Skills and toolsets are switched in the Bot's own profile config (`skills.disabled`,
// `skills.auto_load`, `platform_toolsets.cli`), so every signed-in person may change them for any Bot.
// The one exception: turning on a toolset Hermes installs a program for (computer use) changes the
// whole machine, so only the superadmin may. A skill is a Bot's instructions, so anyone signed in
// writes one, and the change log undoes it; its scripts run with the Bot's own access, which its
// instructions already reach through the Bot's terminal, and Hermes scans each file it writes.
// Installing one from the hub downloads third-party code, so it is the superadmin's, after Hermes's
// own scan, and never when the scan blocks it; turning an installed one on for other Bots is the
// superadmin's too.
// Plugins run their own code on the machine with the Bot's access, so installing one and turning
// one on or off are the superadmin's; anyone signed in may look.

const botInput = z.object({ botId: botIdSchema });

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

function forProfile<T>(
  context: Pick<Context, "hermes">,
  botId: string,
  run: (hub: HermesHub, profile: string) => Promise<T>,
): Promise<T> {
  return fromHermes(context, (hub) => run(hub, profileName(hub, botId)), botId);
}

/** Runs a change to a skill and words why Hermes or the skill's place did not allow it. */
const onSkill = <T>(
  context: Pick<Context, "hermes">,
  botId: string,
  errors: SkillErrors,
  change: (hub: HermesHub, profile: string) => Promise<T>,
): Promise<T> =>
  forProfile(context, botId, (hub, profile) =>
    change(hub, profile).catch((error: unknown) => {
      if (error instanceof skills.SkillUnknown) throw new ORPCError("NOT_FOUND");
      if (error instanceof skillWriting.SkillTaken) throw errors.SKILL_TAKEN();
      if (error instanceof skillWriting.SkillFixed) throw errors.SKILL_FIXED();
      if (error instanceof skillWriting.SkillChanged) throw errors.SKILL_CHANGED();
      if (error instanceof skillWriting.SkillRefused)
        throw errors.SKILL_REFUSED({ message: error.message });
      throw error;
    }),
  );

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

const toSkill = (skill: skills.HermesSkill): Skill => ({
  name: skill.name,
  category: skill.category,
  description: skill.description,
  use: skill.use,
  origin: originOf(skill),
  uses: Math.round(skill.uses),
  locked: skill.locked,
});

/** The skill, refused to a Bot when it is locked: the lock holds Bots back, not people. */
async function notLocked(hub: HermesHub, actor: CallerActor, profile: string, name: string) {
  const read = await skillWriting.readSkill(hub, profile, name);
  if (read.skill.locked && actor.kind === "bot") throw new skillWriting.SkillFixed(name);
  return read;
}

const mayTurnOn = (name: string, superadmin: boolean) =>
  superadmin || !toolsets.TOOLSETS_THAT_INSTALL.has(name);

// Families whose service another setting owns, for every Bot at once and on the Models page: a
// setup here would make one Bot differ from the rest, so these are refused with the owner's name.
export const SET_UP_WITH: Readonly<Record<string, string>> = {
  image_gen: "accounts.setPictures",
  tts: "voice.choose",
  stt: "voice.choose",
  vision: "accounts.setHelper",
};

const setupErrors = {
  SET_UP_ELSEWHERE: { status: 409 },
  SERVICE_UNKNOWN: { status: 404 },
} as const;

function ownedFamily(name: string, refuse: (owner: string) => Error): void {
  const owner = SET_UP_WITH[name];
  if (owner) throw refuse(owner);
}

/** The family's setup as Hermes has it; NOT_FOUND for a family the Bot does not have. */
function readSetup(api: HermesHub["api"], profile: string, name: string) {
  return toolsets.readToolsetSetup(api, profile, name).catch((error: unknown) => {
    if (error instanceof toolsets.ToolsetUnknown) throw new ORPCError("NOT_FOUND");
    throw error;
  });
}

const toSetup = (setup: toolsets.ToolsetSetup): ToolSetup => ({
  name: setup.name,
  on: setup.on,
  ready: setup.ready,
  services: setup.services.map(({ install: _install, ...service }) => service),
});

/** Hermes's words with every value the caller sent taken out, for a refusal a Bot reads. */
const scrub = (text: string, values: readonly string[]) =>
  values.reduce((out, value) => out.split(value).join("[value]"), text);

export const abilitiesRouter = {
  /** The Bot's know-how: every skill its profile can load, on or off. */
  skills: protectedProcedure
    .input(botInput)
    .output(z.array(skillSchema))
    .handler(({ context, input }) =>
      forProfile(context, input.botId, async (hub, profile) =>
        (await skills.listSkills(hub.api, profile)).map(toSkill),
      ),
    ),

  /** One skill's document, where it lives and the version a change to it names. */
  skill: protectedProcedure
    .input(botInput.extend({ name: skillNameSchema }))
    .output(skillDetailSchema)
    .errors(skillErrors)
    .handler(({ context, input, errors }) =>
      onSkill(context, input.botId, errors, async (hub, profile) => {
        const { content, files, version, place } = await skillWriting.readSkill(
          hub,
          profile,
          input.name,
        );
        return {
          name: input.name,
          content,
          description: skillWriting.skillDescription(content),
          files: files.map(({ path, bytes }) => ({ path, bytes })),
          version,
          place,
        };
      }),
    ),

  /** The text of one file beside a skill's SKILL.md, by its path in the skill. */
  skillFile: protectedProcedure
    .input(botInput.extend({ name: skillNameSchema, path: skillFilePathSchema }))
    .output(z.object({ path: z.string(), content: z.string() }))
    .errors(skillErrors)
    .handler(({ context, input, errors }) =>
      onSkill(context, input.botId, errors, async (hub, profile) => ({
        path: input.path,
        content: await skillWriting.readSkillText(hub, profile, input.name, input.path),
      })),
    ),

  /** Sets when this Bot uses one of its skills, from its next turn; other Bots keep theirs. */
  setSkill: protectedProcedure
    .input(botInput.extend({ name: skillNameSchema, use: skillUseSchema }))
    .output(z.object({ use: skillUseSchema }))
    .errors(skillErrors)
    .handler(({ context, input, errors }) =>
      onSkill(context, input.botId, errors, async (hub, profile) => {
        await skills.setSkillUse(hub, profile, input.name, input.use);
        return { use: input.use };
      }),
    ),

  /**
   * Writes a new skill into this Bot, with the files beside its SKILL.md. The description says when
   * to use it and is all the Bot sees until it opens the skill. On the Bot that runs the company's
   * reviews it becomes every Bot's.
   */
  createSkill: protectedProcedure
    .input(botInput.extend({ name: newSkillNameSchema, ...skillWrittenSchema.shape }))
    .output(z.object({ undo: z.string(), company: z.boolean() }))
    .errors(skillErrors)
    .handler(({ context, input, errors }) =>
      onSkill(context, input.botId, errors, async (hub, profile) => {
        const { botId: _botId, ...written } = input;
        const step = await skillWriting.createSkill(hub, profile, written);
        return {
          undo: await recordSkill(context.db, hub, context.actor, input.name, step),
          company: step.holder === null,
        };
      }),
    ),

  /**
   * Changes a skill's description and text, and writes or removes files beside its SKILL.md.
   * `version` is the one `abilities.skill` gave. A company skill changes for every Bot that uses it.
   */
  saveSkill: protectedProcedure
    .input(botInput.extend({ name: skillNameSchema, ...skillSavedSchema.shape }))
    .output(z.object({ undo: z.string() }))
    .errors(skillErrors)
    .handler(({ context, input, errors }) =>
      onSkill(context, input.botId, errors, async (hub, profile) => {
        const { botId: _botId, ...saved } = input;
        const { content } = await notLocked(hub, context.actor, profile, input.name);
        const description = skillWriting.skillDescription(content);
        if (input.description !== description && input.description.length > SKILL_DESCRIPTION_MAX)
          throw new ORPCError("BAD_REQUEST", {
            message: `A description is at most ${SKILL_DESCRIPTION_MAX} characters.`,
          });
        const step = await skillWriting.saveSkill(hub, profile, saved);
        return { undo: await recordSkill(context.db, hub, context.actor, input.name, step) };
      }),
    ),

  /** Removes a skill from this Bot, or a company one from every Bot; `undo` brings it back. */
  removeSkill: protectedProcedure
    .input(botInput.extend({ name: skillNameSchema }))
    .output(z.object({ undo: z.string().nullable() }))
    .errors(skillErrors)
    .handler(({ context, input, errors }) =>
      onSkill(context, input.botId, errors, async (hub, profile) => {
        await notLocked(hub, context.actor, profile, input.name);
        const step = await skillWriting.removeSkill(hub, profile, input.name);
        const undo = await recordSkill(context.db, hub, context.actor, input.name, step);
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
      onSkill(context, input.botId, errors, async (hub, profile) => {
        const readers = await skillWriting.skillReaders(hub, profile, input.name);
        return (
          readers && {
            ...readers,
            bots: readers.bots.map((bot) => ({ ...bot, id: botIdOf(hub, bot.id) })),
          }
        );
      }),
    ),

  /**
   * Turns this Bot's skill on for other Bots too. It stays one skill: from then on it is the
   * company's, a change to it reaches every Bot that uses it, and `setSkill` turns it off for one.
   */
  shareSkill: protectedProcedure
    .input(botInput.extend({ name: skillNameSchema, with: z.array(botIdSchema).min(1).max(200) }))
    .output(z.object({ shared: z.literal(true) }))
    .errors(skillErrors)
    .handler(({ context, input, errors }) =>
      onSkill(context, input.botId, errors, async (hub, profile) => {
        const { place } = await skillWriting.readSkill(hub, profile, input.name);
        if (place === "installed" && context.person?.superadmin !== true)
          throw new ORPCError("FORBIDDEN");
        await skillWriting.shareSkill(
          hub,
          profile,
          input.name,
          input.with.filter((id) => id !== input.botId).map((id) => profileName(hub, id)),
        );
        return { shared: true as const };
      }),
    ),

  /** Whether a Bot made from now on starts with a company skill on. */
  setSkillForNewBots: protectedProcedure
    .input(botInput.extend({ name: skillNameSchema, on: z.boolean() }))
    .output(z.object({ on: z.boolean() }))
    .errors(skillErrors)
    .handler(({ context, input, errors }) =>
      onSkill(context, input.botId, errors, async (hub, profile) => {
        await skillWriting.setSkillForNewBots(hub, profile, input.name, input.on);
        return { on: input.on };
      }),
    ),

  /** The newest changes to the Bot's skills, by the Bot, its background review or a person. */
  skillChanges: protectedProcedure
    .input(botInput)
    .output(z.array(skillChangeSchema))
    .handler(({ context, input }) =>
      fromHermes(
        context,
        (hub) => recentSkillChanges(context.db, hub, input.botId, SKILL_CHANGES_SHOWN),
        input.botId,
      ),
    ),

  /** Puts a skill back as it was before one change. */
  undoSkillChange: protectedProcedure
    .input(botInput.extend({ id: skillChangeSchema.shape.id }))
    .output(z.object({ undone: z.literal(true) }))
    .errors({ NOT_UNDOABLE: { status: 409 } })
    .handler(({ context, input, errors }) =>
      forProfile(context, input.botId, async (hub, profile) => {
        const written = await undoSkill(
          context.db,
          context.hermes,
          context.actor,
          input.id,
          input.botId,
        ).catch((error: unknown) => {
          // Hermes's ledger keeps what the Bot itself changed.
          if (error instanceof EntryNotFound) return null;
          if (error instanceof NotUndoable) throw errors.NOT_UNDOABLE();
          throw error;
        });
        if (written === false) throw new ORPCError("NOT_FOUND");
        if (written === null) await skills.undoSkillChange(hub, profile, input.id);
        return { undone: true as const };
      }),
    ),

  /** The Bot's tool families, on or off, and whether the caller may turn each on. */
  tools: protectedProcedure
    .input(botInput)
    .output(z.array(toolFamilySchema))
    .handler(({ context, input }) =>
      forProfile(context, input.botId, async (hub, profile) => {
        const superadmin = context.person?.superadmin === true;
        return (await toolsets.listToolsets(hub.api, profile)).map((toolset) => ({
          name: toolset.name,
          label: toolset.label,
          description: toolset.description,
          on: toolset.enabled,
          ready: toolset.configured,
          tools: toolset.tools,
          canTurnOn: mayTurnOn(toolset.name, superadmin),
          setUpElsewhere: Object.hasOwn(SET_UP_WITH, toolset.name),
        }));
      }),
    ),

  /** A tool family's services: what each needs, which values are secrets and which is in use. */
  toolSetup: protectedProcedure
    .input(botInput.extend({ name: toolNameSchema }))
    .output(toolSetupSchema)
    .errors(setupErrors)
    .handler(({ context, input, errors }) => {
      ownedFamily(input.name, (owner) =>
        errors.SET_UP_ELSEWHERE({ message: `Set ${input.name} up with ${owner}.` }),
      );
      return forProfile(context, input.botId, async (hub, profile) =>
        toSetup(await readSetup(hub.api, profile, input.name)),
      );
    }),

  /**
   * Sets a tool family's service up for this Bot: picks `service`, writes its `values` and turns the
   * family on when `turnOn`. A key spends the company's money, so it is the owner's. A Bot sets a
   * value Hermes does not mark secret itself and asks a person for the rest with `request_secret`.
   */
  setUpTool: superadminProcedure
    .input(botInput.extend(toolSetUpInputSchema.shape))
    .output(toolSetUpResultSchema)
    .errors(setupErrors)
    .handler(({ context, input, errors }) => {
      ownedFamily(input.name, (owner) =>
        errors.SET_UP_ELSEWHERE({ message: `Set ${input.name} up with ${owner}.` }),
      );
      return forProfile(context, input.botId, async (hub, profile) => {
        const setup = await readSetup(hub.api, profile, input.name);
        const keys = Object.keys(input.values);
        if (context.actor.kind === "bot") {
          const kept = toolsets.secretKeys(setup, input.service, keys);
          if (kept.length > 0)
            throw new ORPCError("BAD_REQUEST", {
              message: secretRefusal(kept.map((key) => `values.${key}`)),
            });
        }
        try {
          const result = await toolsets.setUpToolset(hub.api, profile, setup, input);
          // Running Bots read keys from their environment; a gateway that is down reads them on start.
          if (keys.length > 0) await accounts.reloadKeys(hub);
          return result;
        } catch (error) {
          if (error instanceof toolsets.ServiceUnknown)
            throw errors.SERVICE_UNKNOWN({
              message: `No service ${input.service}; read abilities.toolSetup for the names.`,
            });
          if (error instanceof toolsets.ServiceElsewhere)
            throw errors.SET_UP_ELSEWHERE({
              message: `${input.service} needs a sign-in Novogent does not make; choose another service.`,
            });
          if (error instanceof toolsets.ServiceValueUnknown)
            throw new ORPCError("BAD_REQUEST", {
              message: `${input.service} reads no ${error.keys.join(", ")}.`,
            });
          if (error instanceof toolsets.ServiceValueRefused)
            throw new ORPCError("BAD_REQUEST", {
              message: scrub(error.detail, Object.values(input.values)) || "A value was refused.",
            });
          throw error;
        }
      });
    }),

  /**
   * Turns one tool family on or off for this Bot. `settingUp` is true when Hermes started
   * installing what the family needs, which runs on in the background.
   */
  setTool: protectedProcedure
    .input(botInput.extend({ name: toolNameSchema, on: z.boolean() }))
    .output(z.object({ on: z.boolean(), settingUp: z.boolean() }))
    .handler(({ context, input }) => {
      if (input.on && !mayTurnOn(input.name, context.person?.superadmin === true)) {
        throw new ORPCError("FORBIDDEN");
      }
      return forProfile(context, input.botId, async (hub, profile) => {
        const result = await toolsets.setToolsetEnabled(hub.api, profile, input.name, input.on);
        return { on: result.enabled, settingUp: result.setupStarted };
      });
    }),

  /** Skills in the hub that match the words, marked when this Bot already has them. */
  hubSearch: protectedProcedure
    .input(botInput.extend({ query: z.string().trim().min(1).max(100) }))
    .output(z.array(hubSkillSchema))
    .handler(({ context, input }) =>
      forProfile(context, input.botId, async (hub, profile) => {
        const [found, company] = await Promise.all([
          skills.searchSkillHub(hub.api, profile, input.query),
          skillWriting.companySkillNames(hub),
        ]);
        return found.map((skill) => ({
          ...skill,
          installed: skill.installed || company.has(skill.name),
        }));
      }),
    ),

  /** Hermes's security scan of a hub skill, before anything is installed. */
  hubScan: protectedProcedure
    .input(botInput.extend({ identifier: hubIdentifierSchema }))
    .output(hubScanSchema)
    .handler(({ context, input }) =>
      forProfile(context, input.botId, (hub, profile) =>
        skills.scanHubSkill(hub.api, profile, input.identifier),
      ),
    ),

  /** Installs a hub skill into this Bot after scanning it again; a blocked skill is refused. */
  hubInstall: superadminProcedure
    .input(botInput.extend({ identifier: hubIdentifierSchema }))
    .output(z.object({ action: z.string() }))
    .errors({ BLOCKED: { status: 409 } })
    .handler(({ context, input, errors }) =>
      forProfile(context, input.botId, async (hub, profile) => {
        const scan = await skills.scanHubSkill(hub.api, profile, input.identifier);
        if (scan.policy === "block") throw errors.BLOCKED();
        return { action: await skills.installHubSkill(hub.api, profile, input.identifier) };
      }),
    ),

  /** Where an install stands; once done, the Bot's next turn has the skill. */
  hubInstallState: protectedProcedure
    .input(botInput.extend({ action: z.string().min(1).max(400) }))
    .output(z.object({ state: z.enum(["running", "done", "failed"]) }))
    .handler(({ context, input }) =>
      forProfile(context, input.botId, async (hub, profile) => {
        const state = await skills.hubActionState(hub.api, profile, input.action);
        if (state === "done") await profiles.refreshPromptsAfterSave(hub, profile);
        return { state };
      }),
    ),

  /** The plugins installed into the Bot, each on or off. */
  plugins: protectedProcedure
    .input(botInput)
    .output(z.array(botPluginSchema))
    .handler(({ context, input }) =>
      forProfile(context, input.botId, async (hub, profile) =>
        (await plugins.listBotPlugins(hub, profile)).map(({ enabled, ...plugin }) => ({
          ...plugin,
          on: enabled,
        })),
      ),
    ),

  /** Turns an installed plugin on or off for this Bot; it never replaces Hermes's own tools. */
  setPlugin: superadminProcedure
    .input(botInput.extend({ name: pluginNameSchema, on: z.boolean() }))
    .output(z.object({ on: z.boolean() }))
    .handler(({ context, input }) =>
      forProfile(context, input.botId, async (hub, profile) => ({
        on: await plugins.setBotPluginEnabled(hub, profile, input.name, input.on),
      })),
    ),

  /** Entries of Hermes's curated plugin catalog that match the words. */
  pluginSearch: protectedProcedure
    .input(botInput.extend({ query: z.string().trim().min(1).max(100) }))
    .output(z.array(catalogPluginSchema))
    .handler(({ context, input }) =>
      forProfile(context, input.botId, (hub, profile) =>
        plugins.searchPluginCatalog(hub, profile, input.query),
      ),
    ),

  /** Installs a catalog plugin into this Bot and turns it on; Hermes's scan can still refuse it. */
  pluginInstall: superadminProcedure
    .input(botInput.extend({ name: pluginNameSchema }))
    .output(z.object({ job: z.string() }))
    .handler(({ context, input }) =>
      forProfile(context, input.botId, async (hub, profile) => ({
        job: plugins.startPluginInstall(hub, profile, input.name),
      })),
    ),

  /** Where a plugin install stands. */
  pluginInstallState: protectedProcedure
    .input(botInput.extend({ job: z.uuid() }))
    .output(z.object({ state: z.enum(["running", "done", "failed"]) }))
    .handler(({ context, input }) =>
      forProfile(context, input.botId, async (hub, profile) => ({
        state: plugins.pluginInstallState(hub.bot(profile), input.job),
      })),
    ),
};
