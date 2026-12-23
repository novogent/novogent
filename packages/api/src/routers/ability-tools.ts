import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { ownDevice } from "../access/own-device";
import { runPluginAction, runToolAction } from "../company/ability-dispatch";
import { BindingError } from "../company/bindings";
import { callerPlaceAway } from "../company/command-place";
import { keyValue } from "../company/password-actions";
import { namesAddress } from "../company/saved-address";
import { catalogQuery, installAction, installState, toolToggle } from "../company/tool-actions";
import type { Context } from "../context";
import { protectedProcedure, superadminProcedure } from "../index";
import {
  botPluginSchema,
  catalogPluginSchema,
  hubIdentifierSchema,
  hubScanSchema,
  hubSkillSchema,
  pluginKeySchema,
  pluginNameSchema,
  pluginUpdateAcceptSchema,
  pluginUpdateProgressSchema,
  pluginUpdatesSchema,
  toolFamilySchema,
  toolNameSchema,
  toolSetUpInputSchema,
  toolSetUpResultSchema,
  toolSetupSchema,
} from "../schemas/abilities";
import { botIdSchema } from "../schemas/bots";
import { keyNameSchema } from "../schemas/passwords";
import { secretRefusal } from "../schemas/secret";

const botInput = z.object({ botId: botIdSchema });
const catalogInput = botInput.extend({ query: catalogQuery });
const hubInput = botInput.extend({ identifier: hubIdentifierSchema });
const pluginInput = botInput.extend({ name: pluginNameSchema });
const progress = z.object({ state: installState });

/** Families whose service has its own setting on the Models page. */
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
  if (Object.hasOwn(SET_UP_WITH, name) && owner) throw refuse(owner);
}

/** Refuses a Bot whose own commands run apart from the server: what it installs would run on it. */
async function mayInstall(context: Context, botId: string, signal?: AbortSignal): Promise<void> {
  if (await callerPlaceAway(context, signal))
    throw ownDevice(
      `/bots/${botId}/abilities`,
      "Your commands run apart from the server, and this installs a program on it.",
    );
}

/**
 * `mayInstall` for a Bot that turns a tool family on or picks a service in it, when that starts
 * Hermes's install: a service says whether it still needs one, and turning a family on installs
 * what it needs while none of its services is ready.
 */
async function mayTurnOn(
  context: Context,
  choice: { botId: string; name: string; turnOn: boolean; service?: string },
  signal?: AbortSignal,
): Promise<void> {
  if (!context.bot) return;
  const { botId, name, turnOn, service } = choice;
  const reply = await runToolAction(context, botId, { op: "toolSetup", name }, signal);
  if (reply.op !== "toolSetup") throw new BindingError("mismatch");
  const { services } = reply.setup;
  const waiting = services.filter((each) => each.state === "install");
  const starts =
    waiting.some((each) => each.name === service) ||
    (turnOn && waiting.length > 0 && !services.some((each) => each.state === "ready"));
  if (starts) await mayInstall(context, botId, signal);
}

export const abilityToolsRouter = {
  /** The Bot's tool families, on or off, and whether the caller may turn each on. */
  tools: protectedProcedure
    .input(botInput)
    .output(z.array(toolFamilySchema))
    .handler(async ({ context, input, signal }) => {
      const reply = await runToolAction(context, input.botId, { op: "tools" }, signal);
      if (reply.op !== "tools") throw new BindingError("mismatch");
      return reply.families.map((family) => ({
        ...family,
        canTurnOn: context.access.owner,
        setUpElsewhere: Object.hasOwn(SET_UP_WITH, family.name),
      }));
    }),

  /** A tool family's services, what each needs, which values are secrets and which is in use. */
  toolSetup: protectedProcedure
    .input(botInput.extend({ name: toolNameSchema }))
    .output(toolSetupSchema)
    .errors(setupErrors)
    .handler(async ({ context, input, errors, signal }) => {
      ownedFamily(input.name, (owner) =>
        errors.SET_UP_ELSEWHERE({ message: `Set ${input.name} up with ${owner}.` }),
      );
      const reply = await runToolAction(
        context,
        input.botId,
        { op: "toolSetup", name: input.name },
        signal,
      );
      if (reply.op !== "toolSetup" || reply.setup.name !== input.name)
        throw new BindingError("mismatch");
      return reply.setup;
    }),

  /**
   * Picks a service, writes its values and turns the family on when requested. A key spends the
   * company's money, so it is the owner's. A Bot asks a person with request_secret for secrets and
   * for the address of a service: Hermes sends a saved key to whatever address stands beside it.
   */
  setUpTool: superadminProcedure
    .input(botInput.extend(toolSetUpInputSchema.shape))
    .output(toolSetUpResultSchema)
    .errors(setupErrors)
    .handler(async ({ context, input, errors, signal }) => {
      ownedFamily(input.name, (owner) =>
        errors.SET_UP_ELSEWHERE({ message: `Set ${input.name} up with ${owner}.` }),
      );
      const { botId, ...choice } = input;
      await mayTurnOn(context, input, signal);
      const reply = await runToolAction(
        context,
        botId,
        {
          op: "setUpTool",
          ...choice,
          actor: context.actor.kind,
          handed: context.bot?.handed?.flatMap((name) =>
            name.startsWith("values.") ? [name.slice("values.".length)] : [],
          ),
        },
        signal,
      );
      if (reply.op !== "setUpTool") throw new BindingError("mismatch");
      const outcome = reply.outcome;
      switch (outcome.status) {
        case "done":
          return outcome.result;
        case "secret": {
          const refusal = secretRefusal(outcome.keys.map((key) => `values.${key}`));
          const address = outcome.keys.some((key) => namesAddress(key, input.values[key]));
          throw new ORPCError("BAD_REQUEST", {
            message: address
              ? `${refusal} A service's address comes from the person like its key.`
              : refusal,
          });
        }
        case "unknownService":
          throw errors.SERVICE_UNKNOWN({
            message: `No service ${input.service}. Read abilities.toolSetup for the names.`,
          });
        case "elsewhere":
          throw errors.SET_UP_ELSEWHERE({
            message: `${input.service} needs a sign-in Novogent does not make. Choose another service.`,
          });
        case "unknownKeys":
          throw new ORPCError("BAD_REQUEST", {
            message: `${input.service} reads no ${outcome.keys.join(", ")}.`,
          });
        case "refused":
          throw new ORPCError("BAD_REQUEST", { message: outcome.detail });
      }
    }),

  /**
   * Turns one tool family on or off; one may install its program on the machine, which a Bot whose
   * own commands run elsewhere leaves to an owner.
   */
  setTool: superadminProcedure
    .input(botInput.extend({ name: toolNameSchema, on: z.boolean() }))
    .output(toolToggle)
    .handler(async ({ context, input, signal }) => {
      if (input.on)
        await mayTurnOn(context, { botId: input.botId, name: input.name, turnOn: true }, signal);
      const reply = await runToolAction(
        context,
        input.botId,
        {
          op: "setTool",
          name: input.name,
          on: input.on,
        },
        signal,
      );
      if (reply.op !== "setTool") throw new BindingError("mismatch");
      return reply.result;
    }),

  /** Skills in the hub that match the words, marked when this Bot already has them. */
  hubSearch: protectedProcedure
    .input(catalogInput)
    .output(z.array(hubSkillSchema))
    .handler(async ({ context, input, signal }) => {
      const reply = await runToolAction(
        context,
        input.botId,
        { op: "hubSearch", query: input.query },
        signal,
      );
      if (reply.op !== "hubSearch") throw new BindingError("mismatch");
      return reply.skills;
    }),

  /** Hermes's security scan of a hub skill, before anything is installed. */
  hubScan: protectedProcedure
    .input(hubInput)
    .output(hubScanSchema)
    .handler(async ({ context, input, signal }) => {
      const reply = await runToolAction(
        context,
        input.botId,
        { op: "hubScan", identifier: input.identifier },
        signal,
      );
      if (reply.op !== "hubScan") throw new BindingError("mismatch");
      return reply.scan;
    }),

  /** Installs a hub skill into this Bot after scanning it again. A blocked skill is refused. */
  hubInstall: superadminProcedure
    .input(hubInput)
    .output(z.object({ action: z.string() }))
    .errors({ BLOCKED: { status: 409 } })
    .handler(async ({ context, input, errors, signal }) => {
      const reply = await runToolAction(
        context,
        input.botId,
        { op: "hubInstall", identifier: input.identifier },
        signal,
      );
      if (reply.op !== "hubInstall") throw new BindingError("mismatch");
      if (reply.action === null) throw errors.BLOCKED();
      return { action: reply.action };
    }),

  /** Where an install stands. Once done, the Bot's next turn has the skill. */
  hubInstallState: protectedProcedure
    .input(botInput.extend({ action: installAction }))
    .output(progress)
    .handler(async ({ context, input, signal }) => {
      const reply = await runToolAction(
        context,
        input.botId,
        { op: "hubInstallState", action: input.action },
        signal,
      );
      if (reply.op !== "hubInstallState") throw new BindingError("mismatch");
      return { state: reply.state };
    }),

  /** The plugins installed into the Bot, each on or off. */
  plugins: protectedProcedure
    .input(botInput)
    .output(z.array(botPluginSchema))
    .handler(async ({ context, input, signal }) => {
      const reply = await runToolAction(context, input.botId, { op: "plugins" }, signal);
      if (reply.op !== "plugins") throw new BindingError("mismatch");
      return reply.plugins;
    }),

  /** Turns an installed plugin on or off for this Bot without replacing Hermes's own tools. */
  setPlugin: superadminProcedure
    .input(pluginInput.extend({ on: z.boolean() }))
    .output(z.object({ on: z.boolean() }))
    .handler(async ({ context, input, signal }) => {
      const reply = await runToolAction(
        context,
        input.botId,
        { op: "setPlugin", name: input.name, on: input.on },
        signal,
      );
      if (reply.op !== "setPlugin") throw new BindingError("mismatch");
      return { on: reply.on };
    }),

  /** Entries of Hermes's curated plugin catalog that match the words. */
  pluginSearch: protectedProcedure
    .input(catalogInput)
    .output(z.array(catalogPluginSchema))
    .handler(async ({ context, input, signal }) => {
      const reply = await runToolAction(
        context,
        input.botId,
        { op: "pluginSearch", query: input.query },
        signal,
      );
      if (reply.op !== "pluginSearch") throw new BindingError("mismatch");
      return reply.plugins;
    }),

  /**
   * Installs a catalog plugin into this Bot and turns it on if Hermes's scan permits it. A plugin
   * runs on the server itself, so a Bot whose own commands run elsewhere leaves it to an owner.
   */
  pluginInstall: superadminProcedure
    .input(pluginInput)
    .output(z.object({ job: z.string() }))
    .handler(async ({ context, input, signal }) => {
      await mayInstall(context, input.botId, signal);
      const reply = await runToolAction(
        context,
        input.botId,
        { op: "pluginInstall", name: input.name },
        signal,
      );
      if (reply.op !== "pluginInstall") throw new BindingError("mismatch");
      return { job: reply.job };
    }),

  /** Where a plugin install stands. */
  pluginInstallState: protectedProcedure
    .input(botInput.extend({ job: z.uuid() }))
    .output(progress)
    .handler(async ({ context, input, signal }) => {
      const reply = await runToolAction(
        context,
        input.botId,
        { op: "pluginInstallState", job: input.job },
        signal,
      );
      if (reply.op !== "pluginInstallState") throw new BindingError("mismatch");
      return { state: reply.state };
    }),

  /** Which of the Bot's plugins have a newer version, and whether Hermes updates them by itself. */
  pluginUpdates: protectedProcedure
    .input(botInput)
    .output(pluginUpdatesSchema)
    .handler(
      async ({ context, input, signal }) =>
        (await runPluginAction(context, input.botId, { op: "updates" }, signal)).updates,
    ),

  /**
   * Starts updating one plugin, or every one that has an update. An update that adds something or
   * that Hermes's check questions changes nothing until a person, never a Bot, sends the same
   * plugin again with their yes in `accept`.
   */
  updatePlugins: superadminProcedure
    .input(
      z.union([
        pluginInput.extend({ accept: pluginUpdateAcceptSchema.optional() }).strict(),
        botInput.strict(),
      ]),
    )
    .output(z.object({ job: z.uuid() }))
    .handler(async ({ context, input, signal }) => {
      const { botId, ...choice } = input;
      if (context.bot && "accept" in choice && choice.accept)
        throw ownDevice(`/bots/${botId}/abilities`, "A person reads what this update adds.");
      await mayInstall(context, botId, signal);
      const { job } = await runPluginAction(context, botId, { op: "update", ...choice }, signal);
      return { job };
    }),

  /** Where a plugin update stands and what came of each plugin. */
  pluginUpdateState: superadminProcedure
    .input(botInput.extend({ job: z.uuid() }))
    .output(pluginUpdateProgressSchema)
    .handler(async ({ context, input, signal }) => {
      const action = { op: "updateState", job: input.job } as const;
      return (await runPluginAction(context, input.botId, action, signal)).progress;
    }),

  /** Turns Hermes's daily updates of the Bot's plugins on or off. */
  setPluginAutoUpdate: superadminProcedure
    .input(botInput.extend({ on: z.boolean() }))
    .output(z.object({ on: z.boolean() }))
    .handler(async ({ context, input, signal }) => {
      const action = { op: "setAuto", on: input.on } as const;
      return { on: (await runPluginAction(context, input.botId, action, signal)).on };
    }),

  /** Removes an installed plugin with its settings; the keys a person saved for it stay. */
  removePlugin: superadminProcedure
    .input(pluginInput)
    .output(z.object({ ok: z.literal(true) }))
    .handler(async ({ context, input, signal }) => {
      await runPluginAction(context, input.botId, { op: "remove", name: input.name }, signal);
      return { ok: true as const };
    }),

  /** The keys an installed plugin reads and whether the Bot holds each, never a value. */
  pluginKeys: protectedProcedure
    .input(pluginInput)
    .output(z.array(pluginKeySchema))
    .handler(
      async ({ context, input, signal }) =>
        (await runPluginAction(context, input.botId, { op: "keys", name: input.name }, signal))
          .keys,
    ),

  /** Saves a key an installed plugin reads. Only a name `pluginKeys` lists is written. */
  savePluginKey: superadminProcedure
    .input(pluginInput.extend({ key: keyNameSchema, value: keyValue }))
    .output(z.object({ ok: z.literal(true) }))
    .handler(async ({ context, input, signal }) => {
      const { botId, ...rest } = input;
      await runPluginAction(context, botId, { op: "saveKey", ...rest }, signal);
      return { ok: true as const };
    }),
};
