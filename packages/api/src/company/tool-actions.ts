import {
  accounts,
  HermesApiError,
  mcp,
  NoSuchBot,
  plugins,
  profiles,
  skills,
  skillWriting,
  toolsets,
  type HermesHub,
} from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import {
  botPluginSchema,
  catalogPluginSchema,
  hubIdentifierSchema,
  hubScanSchema,
  hubSkillSchema,
  pluginNameSchema,
  toolFamilySchema,
  toolNameSchema,
  toolServiceFieldSchema,
  toolServiceSchema,
  toolSetUpInputSchema,
  toolSetUpResultSchema,
  toolSetupSchema,
} from "../schemas/abilities";
import { namesAddress } from "./saved-address";

export const catalogQuery = z.string().trim().min(1).max(100);
export const installAction = z.string().min(1).max(400);
export const installState = z.enum(["running", "done", "failed"]);
export const toolToggle = toolSetUpResultSchema.strict();

/** The company server authorizes each operation and identifies who supplied the setup values. */
export const toolAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("tools") }),
  z.strictObject({ op: z.literal("toolSetup"), name: toolNameSchema }),
  toolSetUpInputSchema.strict().extend({
    op: z.literal("setUpTool"),
    actor: z.enum(["person", "bot"]),
    /** The keys among `values` a Bot made itself and handed over in a file. */
    handed: z.array(z.string().max(200)).max(16).optional(),
  }),
  z.strictObject({ op: z.literal("setTool"), name: toolNameSchema, on: z.boolean() }),
  z.strictObject({ op: z.literal("hubSearch"), query: catalogQuery }),
  z.strictObject({ op: z.literal("hubScan"), identifier: hubIdentifierSchema }),
  z.strictObject({ op: z.literal("hubInstall"), identifier: hubIdentifierSchema }),
  z.strictObject({ op: z.literal("hubInstallState"), action: installAction }),
  z.strictObject({ op: z.literal("plugins") }),
  z.strictObject({ op: z.literal("setPlugin"), name: pluginNameSchema, on: z.boolean() }),
  z.strictObject({ op: z.literal("pluginSearch"), query: catalogQuery }),
  z.strictObject({ op: z.literal("pluginInstall"), name: pluginNameSchema }),
  z.strictObject({ op: z.literal("pluginInstallState"), job: z.uuid() }),
]);
export type ToolAction = z.infer<typeof toolAction>;

const setup = toolSetupSchema.strict().extend({
  services: z.array(
    toolServiceSchema.strict().extend({
      fields: z.array(toolServiceFieldSchema.strict()),
    }),
  ),
});
const keys = z.array(toolServiceFieldSchema.shape.key).min(1).max(16);
const setupOutcome = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("done"), result: toolSetUpResultSchema.strict() }),
  z.strictObject({ status: z.literal("secret"), keys }),
  z.strictObject({ status: z.literal("unknownKeys"), keys }),
  z.strictObject({ status: z.literal("unknownService") }),
  z.strictObject({ status: z.literal("elsewhere") }),
  z.strictObject({ status: z.literal("refused"), detail: z.string() }),
]);
const family = toolFamilySchema.omit({ canTurnOn: true, setUpElsewhere: true }).strict();
const scan = hubScanSchema.strict().extend({
  findings: z.array(hubScanSchema.shape.findings.element.strict()),
});

export const toolResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("tools"), families: z.array(family) }),
  z.strictObject({ op: z.literal("toolSetup"), setup }),
  z.strictObject({ op: z.literal("setUpTool"), outcome: setupOutcome }),
  z.strictObject({ op: z.literal("setTool"), result: toolToggle }),
  z.strictObject({ op: z.literal("hubSearch"), skills: z.array(hubSkillSchema.strict()) }),
  z.strictObject({ op: z.literal("hubScan"), scan }),
  z.strictObject({ op: z.literal("hubInstall"), action: installAction.nullable() }),
  z.strictObject({ op: z.literal("hubInstallState"), state: installState }),
  z.strictObject({ op: z.literal("plugins"), plugins: z.array(botPluginSchema.strict()) }),
  z.strictObject({ op: z.literal("setPlugin"), on: z.boolean() }),
  z.strictObject({ op: z.literal("pluginSearch"), plugins: z.array(catalogPluginSchema.strict()) }),
  z.strictObject({ op: z.literal("pluginInstall"), job: z.uuid() }),
  z.strictObject({ op: z.literal("pluginInstallState"), state: installState }),
]);
export type ToolResult = z.infer<typeof toolResult>;

/**
 * The saved secrets that would go to the new `addresses`: the service's `own`, and those of the
 * vendor's other services in the family, because Hermes reads FIRECRAWL_API_KEY and
 * FIRECRAWL_API_URL together whichever of the two services is chosen.
 */
function outdatedSecrets(setup: toolsets.ToolsetSetup, chosen: string, addresses: string[]) {
  const vendors = addresses.map((key) => `${key.split("_", 1)[0]}_`);
  return setup.services.flatMap(({ name, fields }) =>
    fields.flatMap(({ key, secret, set }) => {
      const own = name === chosen;
      const together = own ? addresses.length > 0 : vendors.some((each) => key.startsWith(each));
      return secret && set && together ? [{ key, own }] : [];
    }),
  );
}

/** How a family stands after a change, once the Bot's open conversations have its tools. */
async function standingNow(hub: HermesHub, profile: string, name: string) {
  await mcp.refreshLiveTools(hub.bot(profile));
  const setup = await toolsets.readToolsetSetup(hub.api, profile, name);
  return { on: setup.on, ...(await toolsets.toolsetStanding(hub.api, profile, setup)) };
}

/** Read the selected profile's password flags again before sending any values to Hermes. */
async function configure(
  hub: HermesHub,
  profile: string,
  action: Extract<ToolAction, { op: "setUpTool" }>,
): Promise<z.infer<typeof setupOutcome>> {
  const setup = await toolsets.readToolsetSetup(hub.api, profile, action.name);
  const keys = Object.keys(action.values);
  const secrets = toolsets.secretKeys(setup, action.service, keys);
  const addresses = keys.filter((key) => namesAddress(key, action.values[key]));
  if (action.actor === "bot") {
    const made = secrets.filter((key) => !action.handed?.includes(key));
    const personal = [...new Set([...made, ...addresses])];
    if (personal.length) return { status: "secret", keys: personal };
  }
  const outdated = outdatedSecrets(setup, action.service, addresses).filter(
    ({ key }) => !keys.includes(key),
  );
  const own = outdated.filter((field) => field.own);
  if (own.length)
    return {
      status: "refused",
      detail: `Saved for the address before this change: ${own.map(({ key }) => key).join(", ")}. Give each again with the new address.`,
    };
  try {
    const result = await toolsets.setUpToolset(hub.api, profile, setup, {
      ...action,
      forget: [...new Set(outdated.map(({ key }) => key))],
    });
    if (keys.length) await accounts.reloadKeys(hub);
    const now = await standingNow(hub, profile, action.name);
    return { status: "done", result: { ...now, settingUp: now.settingUp || result.settingUp } };
  } catch (error) {
    if (error instanceof toolsets.ServiceUnknown) return { status: "unknownService" };
    if (error instanceof toolsets.ServiceElsewhere) return { status: "elsewhere" };
    if (error instanceof toolsets.ServiceValueUnknown)
      return { status: "unknownKeys", keys: error.keys };
    if (error instanceof toolsets.ServiceValueRefused) {
      // An upstream refusal can quote all or part of the submitted value.
      const detail = secrets.length
        ? ""
        : Object.values(action.values)
            .sort((a, b) => b.length - a.length)
            .reduce((out, value) => out.split(value).join("[value]"), error.detail);
      return { status: "refused", detail: detail || "A value was refused." };
    }
    throw error;
  }
}

/** Run every read, scan, write and progress check on the verified home. */
export async function executeTool(
  hub: HermesHub,
  profile: string,
  action: ToolAction,
): Promise<ToolResult> {
  const { op } = action;
  try {
    switch (op) {
      case "tools": {
        const families = await toolsets.listToolsets(hub.api, profile);
        return {
          op,
          families: families.map(({ enabled, configured, runs, ...family }) => ({
            ...family,
            on: enabled,
            ready: configured && runs !== false,
            blocked: configured && runs === false,
          })),
        };
      }
      case "toolSetup": {
        const setup = await toolsets.readToolsetSetup(hub.api, profile, action.name);
        const { services, ...family } = setup;
        return {
          op,
          setup: {
            ...family,
            ...(await toolsets.toolsetStanding(hub.api, profile, setup)),
            services: services.map(({ install: _install, ...service }) => service),
          },
        };
      }
      case "setUpTool":
        return { op, outcome: await configure(hub, profile, action) };
      case "setTool": {
        if (action.on) {
          const before = await toolsets.readToolsetSetup(hub.api, profile, action.name);
          const standing = await toolsets.toolsetStanding(hub.api, profile, before);
          // Asked again while its program installs: a second switch would start a second install.
          if (before.on && standing.settingUp) return { op, result: { on: true, ...standing } };
        }
        const result = await toolsets.setToolsetEnabled(hub.api, profile, action.name, action.on);
        if (!action.on)
          return { op, result: { on: result.enabled, ready: false, settingUp: false, why: null } };
        const now = await standingNow(hub, profile, action.name);
        const settingUp = !now.ready && (now.settingUp || result.setupStarted);
        return {
          op,
          result: {
            on: result.enabled,
            ready: now.ready,
            settingUp,
            why: settingUp ? null : now.why,
          },
        };
      }
      case "hubSearch": {
        const [found, company] = await Promise.all([
          skills.searchSkillHub(hub.api, profile, action.query),
          skillWriting.companySkillNames(hub),
        ]);
        return {
          op,
          skills: found.map((skill) => ({
            ...skill,
            installed: skill.installed || company.has(skill.name),
          })),
        };
      }
      case "hubScan":
        return { op, scan: await skills.scanHubSkill(hub.api, profile, action.identifier) };
      case "hubInstall": {
        const scan = await skills.scanHubSkill(hub.api, profile, action.identifier);
        return {
          op,
          action:
            scan.policy === "block"
              ? null
              : await skills.installHubSkill(hub.api, profile, action.identifier),
        };
      }
      case "hubInstallState": {
        const state = await skills.hubActionState(hub.api, profile, action.action);
        if (state === "done") await profiles.refreshPromptsAfterSave(hub, profile);
        return { op, state };
      }
      case "plugins": {
        const found = await plugins.listBotPlugins(hub, profile);
        return { op, plugins: found.map(({ enabled, ...plugin }) => ({ ...plugin, on: enabled })) };
      }
      case "setPlugin":
        return { op, on: await plugins.setBotPluginEnabled(hub, profile, action.name, action.on) };
      case "pluginSearch":
        return { op, plugins: await plugins.searchPluginCatalog(hub, profile, action.query) };
      case "pluginInstall":
        return { op, job: plugins.startPluginInstall(hub, profile, action.name) };
      case "pluginInstallState":
        return { op, state: plugins.pluginInstallState(hub.bot(profile), action.job) };
    }
  } catch (error) {
    // Keep host error details and any submitted values off the wire and out of server logs.
    if (error instanceof toolsets.ToolsetUnknown || error instanceof NoSuchBot)
      throw new ORPCError("NOT_FOUND");
    if (error instanceof HermesApiError)
      throw new ORPCError(error.status === 404 ? "NOT_FOUND" : "BAD_GATEWAY");
    throw new ORPCError("SERVICE_UNAVAILABLE");
  }
}
