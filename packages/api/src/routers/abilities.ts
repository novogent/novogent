import { accounts, plugins, profiles, skills, toolsets, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { protectedProcedure, superadminProcedure } from "../index";
import {
  botPluginSchema,
  catalogPluginSchema,
  hubIdentifierSchema,
  hubScanSchema,
  hubSkillSchema,
  pluginNameSchema,
  skillChangeSchema,
  skillDetailSchema,
  skillNameSchema,
  skillSchema,
  toolFamilySchema,
  toolNameSchema,
  toolSetUpInputSchema,
  toolSetUpResultSchema,
  toolSetupSchema,
  type Skill,
  type SkillOrigin,
  type ToolSetup,
} from "../schemas/abilities";
import { botIdSchema } from "../schemas/bots";
import { secretRefusal } from "../schemas/secret";
import { fromHermes } from "./memory";

// Skills and toolsets are switched in the Bot's own profile config (`skills.disabled`,
// `platform_toolsets.cli`), so every signed-in person may change them for any Bot. The one
// exception: turning on a toolset Hermes installs a program for (computer use) changes the whole
// machine, so only the superadmin may. Installing a skill from the hub downloads third-party code,
// so it is the superadmin's too, after Hermes's own scan, and never when the scan blocks it.
// Plugins run their own code on the machine with the Bot's access, so installing one and turning
// one on or off are the superadmin's; anyone signed in may look.

const botInput = z.object({ botId: botIdSchema });

const SKILL_CHANGES_SHOWN = 8;
const BY = { agent: "bot", curator: "review", user: "person" } as const;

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
  on: skill.enabled,
  origin: originOf(skill),
  uses: Math.round(skill.uses),
  locked: skill.locked,
});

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
function readSetup(api: HermesHub["api"], botId: string, name: string) {
  return toolsets.readToolsetSetup(api, botId, name).catch((error: unknown) => {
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
      fromHermes(context, async (hub) =>
        (await skills.listSkills(hub.api, input.botId)).map(toSkill),
      ),
    ),

  /** One skill's document, shown as plain text. */
  skill: protectedProcedure
    .input(botInput.extend({ name: skillNameSchema }))
    .output(skillDetailSchema)
    .handler(({ context, input }) =>
      fromHermes(context, async (hub) => ({
        name: input.name,
        content: await skills.readSkillContent(hub.api, input.botId, input.name),
      })),
    ),

  /** Turns one skill on or off for this Bot, from its next turn. */
  setSkill: protectedProcedure
    .input(botInput.extend({ name: skillNameSchema, on: z.boolean() }))
    .output(z.object({ on: z.boolean() }))
    .handler(({ context, input }) =>
      fromHermes(context, async (hub) => ({
        on: await skills.setSkillEnabled(hub, input.botId, input.name, input.on),
      })),
    ),

  /** The newest changes to the Bot's skills, by the Bot, its background review or a person. */
  skillChanges: protectedProcedure
    .input(botInput)
    .output(z.array(skillChangeSchema))
    .handler(({ context, input }) =>
      fromHermes(context, async (hub) =>
        (await skills.skillChanges(hub, input.botId, SKILL_CHANGES_SHOWN)).map((change) => ({
          id: change.id,
          at: change.at,
          by: BY[change.actor],
          kind: change.kind,
          skill: change.skill,
          undoable: change.undoable,
        })),
      ),
    ),

  /** Puts the skill files one change touched back as they were before it. */
  undoSkillChange: protectedProcedure
    .input(botInput.extend({ id: skillChangeSchema.shape.id }))
    .output(z.object({ undone: z.literal(true) }))
    .handler(({ context, input }) =>
      fromHermes(context, async (hub) => {
        await skills.undoSkillChange(hub, input.botId, input.id);
        return { undone: true as const };
      }),
    ),

  /** The Bot's tool families, on or off, and whether the caller may turn each on. */
  tools: protectedProcedure
    .input(botInput)
    .output(z.array(toolFamilySchema))
    .handler(({ context, input }) =>
      fromHermes(context, async (hub) => {
        const superadmin = context.person?.superadmin === true;
        return (await toolsets.listToolsets(hub.api, input.botId)).map((toolset) => ({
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
      return fromHermes(context, async (hub) =>
        toSetup(await readSetup(hub.api, input.botId, input.name)),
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
      return fromHermes(context, async (hub) => {
        const setup = await readSetup(hub.api, input.botId, input.name);
        const keys = Object.keys(input.values);
        if (context.actor.kind === "bot") {
          const kept = toolsets.secretKeys(setup, input.service, keys);
          if (kept.length > 0)
            throw new ORPCError("BAD_REQUEST", {
              message: secretRefusal(kept.map((key) => `values.${key}`)),
            });
        }
        try {
          const result = await toolsets.setUpToolset(hub.api, input.botId, setup, input);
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
      return fromHermes(context, async (hub) => {
        const result = await toolsets.setToolsetEnabled(hub.api, input.botId, input.name, input.on);
        return { on: result.enabled, settingUp: result.setupStarted };
      });
    }),

  /** Skills in the hub that match the words, marked when this Bot already has them. */
  hubSearch: protectedProcedure
    .input(botInput.extend({ query: z.string().trim().min(1).max(100) }))
    .output(z.array(hubSkillSchema))
    .handler(({ context, input }) =>
      fromHermes(context, (hub) => skills.searchSkillHub(hub.api, input.botId, input.query)),
    ),

  /** Hermes's security scan of a hub skill, before anything is installed. */
  hubScan: protectedProcedure
    .input(botInput.extend({ identifier: hubIdentifierSchema }))
    .output(hubScanSchema)
    .handler(({ context, input }) =>
      fromHermes(context, (hub) => skills.scanHubSkill(hub.api, input.botId, input.identifier)),
    ),

  /** Installs a hub skill into this Bot after scanning it again; a blocked skill is refused. */
  hubInstall: superadminProcedure
    .input(botInput.extend({ identifier: hubIdentifierSchema }))
    .output(z.object({ action: z.string() }))
    .errors({ BLOCKED: { status: 409 } })
    .handler(({ context, input, errors }) =>
      fromHermes(context, async (hub) => {
        const scan = await skills.scanHubSkill(hub.api, input.botId, input.identifier);
        if (scan.policy === "block") throw errors.BLOCKED();
        return { action: await skills.installHubSkill(hub.api, input.botId, input.identifier) };
      }),
    ),

  /** Where an install stands; once done, the Bot's next turn has the skill. */
  hubInstallState: protectedProcedure
    .input(botInput.extend({ action: z.string().min(1).max(400) }))
    .output(z.object({ state: z.enum(["running", "done", "failed"]) }))
    .handler(({ context, input }) =>
      fromHermes(context, async (hub) => {
        const state = await skills.hubActionState(hub.api, input.botId, input.action);
        if (state === "done") await profiles.refreshPromptsAfterSave(hub, input.botId);
        return { state };
      }),
    ),

  /** The plugins installed into the Bot, each on or off. */
  plugins: protectedProcedure
    .input(botInput)
    .output(z.array(botPluginSchema))
    .handler(({ context, input }) =>
      fromHermes(context, async (hub) =>
        (await plugins.listBotPlugins(hub, input.botId)).map(({ enabled, ...plugin }) => ({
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
      fromHermes(context, async (hub) => ({
        on: await plugins.setBotPluginEnabled(hub, input.botId, input.name, input.on),
      })),
    ),

  /** Entries of Hermes's curated plugin catalog that match the words. */
  pluginSearch: protectedProcedure
    .input(botInput.extend({ query: z.string().trim().min(1).max(100) }))
    .output(z.array(catalogPluginSchema))
    .handler(({ context, input }) =>
      fromHermes(context, (hub) => plugins.searchPluginCatalog(hub, input.botId, input.query)),
    ),

  /** Installs a catalog plugin into this Bot and turns it on; Hermes's scan can still refuse it. */
  pluginInstall: superadminProcedure
    .input(botInput.extend({ name: pluginNameSchema }))
    .output(z.object({ job: z.string() }))
    .handler(({ context, input }) =>
      fromHermes(context, async (hub) => ({
        job: plugins.startPluginInstall(hub, input.botId, input.name),
      })),
    ),

  /** Where a plugin install stands. */
  pluginInstallState: protectedProcedure
    .input(botInput.extend({ job: z.uuid() }))
    .output(z.object({ state: z.enum(["running", "done", "failed"]) }))
    .handler(({ input }) => ({ state: plugins.pluginInstallState(input.botId, input.job) })),
};
