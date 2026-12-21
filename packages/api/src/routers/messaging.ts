import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { runMessagingAction, runScanAction } from "../company/ability-dispatch";
import { requestsChanged } from "../company/access-requests";
import { BindingError } from "../company/bindings";
import {
  changeChannel,
  observeWhatsApp,
  platformIdentity,
  telegramIdentity,
  whatsappIdentity,
} from "../company/channel-owner";
import { directoryParts, type CompanySource } from "../company/installations";
import { protectedProcedure, superadminProcedure } from "../index";
import { botIdSchema } from "../schemas/bots";
import {
  accessRequestsSchema,
  allowResultSchema,
  channelCheckSchema,
  channelInputSchema,
  channelSetupsSchema,
  checkInputSchema,
  gatewayResultSchema,
  messagingOverviewSchema,
  peopleSchema,
  platformSaveInputSchema,
  platformSaveResultSchema,
  requestInputSchema,
  revokeInputSchema,
  setupsInputSchema,
  telegramLinkInputSchema,
  telegramLinkResultSchema,
  telegramStartInputSchema,
  telegramStartResultSchema,
  turnOffResultSchema,
  whatsAppLinkSchema,
  whatsAppStartInputSchema,
  type AccessRequest,
  type ChannelSetups,
  type PlatformSaveResult,
} from "../schemas/messaging";
import { secretRefusal } from "../schemas/secret";

// Setting a channel up, restarting messaging and deciding who may message a Bot are the
// superadmin's: a channel lets people outside Novogent reach a Bot, with its tools and memory, so
// the person who runs the installation decides. Every signed-in person sees how channels stand.

const botInputSchema = z.object({ botId: botIdSchema });

export { toChannel, toPlatform, refusedField, toCheck } from "../company/messaging-actions";

/** Only a live, verified target supplies requests. Saved identities can only report an outage. */
export async function companyRequests(context: CompanySource, signal?: AbortSignal) {
  const parts = await directoryParts(context);
  const requests: AccessRequest[] = [];
  const offline: string[] = [];
  const targets = parts.flatMap(({ current, bots }) => {
    if (current) return bots;
    offline.push(...bots.map((bot) => bot.id));
    return [];
  });
  let next = 0;
  async function visit() {
    for (;;) {
      signal?.throwIfAborted();
      const bot = targets[next++];
      if (!bot) return;
      try {
        const reply = await runMessagingAction(context, bot.id, { op: "requests" }, signal);
        if (reply.op !== "requests") throw new BindingError("mismatch");
        for (const row of reply.pending) requests.push({ ...row, botId: bot.id });
      } catch {
        signal?.throwIfAborted();
        offline.push(bot.id);
      }
    }
  }
  // Leave room on each installation's connection for interactive calls.
  await Promise.all(Array.from({ length: Math.min(4, targets.length) }, visit));
  requests.sort(
    (a, b) =>
      b.at - a.at || a.requestId.localeCompare(b.requestId) || a.botId.localeCompare(b.botId),
  );
  return { requests, offline: offline.sort() };
}

/** A scan first identifies the WhatsApp account when Hermes reports it connected. The
 * company reserves it before the host may enable the adapter, including scans from a card. */
export async function companySetups(
  context: CompanySource,
  botId: string,
  watching: boolean,
  signal?: AbortSignal,
): Promise<ChannelSetups> {
  const result = await runScanAction(context, botId, { op: "setups", watching }, signal);
  if (result.op !== "setups") throw new BindingError("mismatch");
  const { claim, setups } = result;
  if (!claim) return setups;
  const link = setups.whatsapp;
  if (link?.phase !== "saving") throw new BindingError("mismatch");
  const identity = whatsappIdentity(link.account);
  const decide = async (allowed: boolean) => {
    const reply = await runScanAction(
      context,
      botId,
      { op: "whatsAppDecide", claim, allowed },
      signal,
    );
    if (reply.op !== "whatsAppDecide") throw new BindingError("mismatch");
    return reply.link;
  };
  if (!identity) return { ...setups, whatsapp: await decide(false) };
  try {
    const whatsapp = await changeChannel(
      context.db,
      { botId, platform: "whatsapp" },
      identity,
      () => decide(true),
      (updated) => {
        if (updated?.phase === "done" && updated.restart === "started") return "applied";
        if (updated?.failure === "not_saved") return "refused";
        return "uncertain";
      },
      () => decide(false),
    );
    return { ...setups, whatsapp };
  } catch (error) {
    // A card and an open settings screen can read the same pending scan concurrently.
    if (error instanceof ORPCError && error.code === "CONFLICT") return setups;
    throw error;
  }
}

export const messagingRouter = {
  /** How the Bot's Telegram and WhatsApp stand, and whether messaging runs for it. */
  overview: protectedProcedure
    .input(botInputSchema)
    .output(messagingOverviewSchema)
    .handler(async ({ input, context, signal }) => {
      const canManage = context.person?.superadmin === true;
      return observeWhatsApp(context.db, input.botId, async () => {
        const reply = await runMessagingAction(
          context,
          input.botId,
          { op: "overview", canManage },
          signal,
        );
        if (reply.op !== "overview" || reply.overview.canManage !== canManage)
          throw new BindingError("mismatch");
        return reply.overview;
      });
    }),

  /** The Bot's setups in flight; the superadmin's only, since a code lets its scanner in. */
  setups: protectedProcedure
    .input(setupsInputSchema)
    .output(channelSetupsSchema)
    .handler(async ({ input, context, signal }) => {
      if (context.person?.superadmin !== true) return { telegram: null, whatsapp: null };
      return companySetups(context, input.botId, input.watching, signal);
    }),

  /** The Bot's host keeps the Telegram setup alive after it returns a fresh code. */
  telegramStart: superadminProcedure
    .input(telegramStartInputSchema)
    .output(telegramStartResultSchema)
    .handler(async ({ input, context, signal }) => {
      const reply = await runScanAction(
        context,
        input.botId,
        { op: "telegramStart", name: input.name },
        signal,
      );
      if (reply.op !== "telegramStart") throw new BindingError("mismatch");
      return reply.result;
    }),

  /** Stops waiting for Telegram, or puts a finished setup away. */
  telegramCancel: superadminProcedure
    .input(botInputSchema)
    .output(turnOffResultSchema)
    .handler(async ({ input, context, signal }) => {
      const result = await runScanAction(context, input.botId, { op: "telegramCancel" }, signal);
      if (result.op !== "telegramCancel") throw new BindingError("mismatch");
      return { ok: true as const };
    }),

  /**
   * Links a Telegram bot the person already has. The token goes to Hermes only: it is never
   * logged, stored here or sent back.
   */
  telegramLink: superadminProcedure
    .input(telegramLinkInputSchema)
    .output(telegramLinkResultSchema)
    .handler(async ({ input, context, signal }) => {
      return changeChannel(
        context.db,
        { botId: input.botId, platform: "telegram" },
        telegramIdentity(input.token),
        async () => {
          const reply = await runMessagingAction(
            context,
            input.botId,
            { op: "telegramLink", token: input.token },
            signal,
          );
          if (reply.op !== "telegramLink") throw new BindingError("mismatch");
          return reply.result;
        },
        (result) =>
          !result.ok ? "refused" : result.restart === "needed" ? "uncertain" : "applied",
      );
    }),

  /** Shows a WhatsApp code for the Bot and sees the link through. */
  whatsAppStart: superadminProcedure
    .input(whatsAppStartInputSchema)
    .output(whatsAppLinkSchema)
    .handler(async ({ input, context, signal }) => {
      const result = await runScanAction(
        context,
        input.botId,
        { op: "whatsAppStart", mode: input.mode, fresh: input.fresh },
        signal,
      );
      if (result.op !== "whatsAppStart") throw new BindingError("mismatch");
      return result.link;
    }),

  /** Stops showing a WhatsApp code (Hermes stops its bridge), or puts a finished link away. */
  whatsAppCancel: superadminProcedure
    .input(botInputSchema)
    .output(turnOffResultSchema)
    .handler(async ({ input, context, signal }) => {
      const result = await runScanAction(context, input.botId, { op: "whatsAppCancel" }, signal);
      if (result.op !== "whatsAppCancel") throw new BindingError("mismatch");
      return { ok: true as const };
    }),

  /** Hermes's own check of one channel or platform. */
  check: protectedProcedure
    .input(checkInputSchema)
    .output(channelCheckSchema)
    .handler(async ({ input, context, signal }) => {
      const reply = await runMessagingAction(
        context,
        input.botId,
        { op: "check", channel: input.channel },
        signal,
      );
      if (reply.op !== "check") throw new BindingError("mismatch");
      return { verdict: reply.verdict };
    }),

  /**
   * Turns a channel off for the Bot and removes its settings, restarting messaging when the
   * running gateway would otherwise keep answering there.
   */
  turnOff: superadminProcedure
    .input(channelInputSchema)
    .output(turnOffResultSchema)
    .handler(async ({ input, context, signal }) => {
      return changeChannel(
        context.db,
        { botId: input.botId, platform: input.channel },
        null,
        async () => {
          const reply = await runMessagingAction(
            context,
            input.botId,
            { op: "turnOff", channel: input.channel },
            signal,
          );
          if (reply.op !== "turnOff") throw new BindingError("mismatch");
          return { ok: true as const };
        },
        () => "applied",
      );
    }),

  /**
   * Saves one platform's settings or turns it on or off, for this Bot only. Values go to Hermes
   * and never come back. Turning a platform off restarts messaging when the running gateway would
   * otherwise keep answering there; any other change that needs a restart is left to the owner.
   * A Bot's own input sets only what is not a secret; a secret's value comes from a person.
   */
  savePlatform: superadminProcedure
    .input(platformSaveInputSchema)
    .output(platformSaveResultSchema)
    .handler(async ({ input, context, signal }): Promise<PlatformSaveResult> => {
      const { botId, ...change } = input;
      const result = await changeChannel(
        context.db,
        { botId, platform: input.platform },
        platformIdentity(change),
        async () => {
          const reply = await runMessagingAction(
            context,
            botId,
            {
              op: "savePlatform",
              actor: context.actor.kind,
              ...change,
            },
            signal,
          );
          if (reply.op !== "savePlatform") throw new BindingError("mismatch");
          return reply.result;
        },
        (result) =>
          "status" in result || !result.ok
            ? "refused"
            : result.restart === "needed"
              ? "uncertain"
              : "applied",
      );
      if (!("status" in result)) return result;
      if (result.status === "notListed")
        throw new ORPCError("BAD_REQUEST", { message: "Not set up from its fields" });
      if (!result.keys.every((key) => Object.hasOwn(input.values, key)))
        throw new BindingError("mismatch");
      throw new ORPCError("BAD_REQUEST", {
        message: secretRefusal(result.keys.map((key) => `values.${key}`)),
      });
    }),

  /** Starts the Bot's messaging when Hermes reports it stopped; waits for it to come up. */
  startGateway: superadminProcedure
    .input(botInputSchema)
    .output(gatewayResultSchema)
    .handler(async ({ input, context, signal }) => {
      const reply = await runMessagingAction(context, input.botId, { op: "startGateway" }, signal);
      if (reply.op !== "startGateway") throw new BindingError("mismatch");
      return { running: reply.running };
    }),

  /** Restarts messaging now so a saved channel is picked up; work in progress is interrupted. */
  restartGateway: superadminProcedure
    .input(botInputSchema)
    .output(turnOffResultSchema)
    .handler(async ({ input, context, signal }) => {
      const reply = await runMessagingAction(
        context,
        input.botId,
        { op: "restartGateway" },
        signal,
      );
      if (reply.op !== "restartGateway") throw new BindingError("mismatch");
      return { ok: true as const };
    }),

  /** Everyone waiting to message any Bot, newest first, without the ones put aside. */
  requests: superadminProcedure
    .output(accessRequestsSchema)
    .handler(({ context, signal }) => companyRequests(context, signal)),

  /** Who is asking to message the Bot and who it answers, on every platform. */
  people: superadminProcedure
    .input(botInputSchema)
    .output(peopleSchema)
    .handler(async ({ input, context, signal }) => {
      const reply = await runMessagingAction(context, input.botId, { op: "people" }, signal);
      if (reply.op !== "people") throw new BindingError("mismatch");
      return {
        pending: reply.pending.map((row) => ({ ...row, botId: input.botId })),
        allowed: reply.allowed,
      };
    }),

  /** Lets someone in; they can message the Bot at once. `ok: false` when the request ran out. */
  allow: superadminProcedure
    .input(requestInputSchema)
    .output(allowResultSchema)
    .handler(async ({ input, context, signal }) => {
      const { botId, ...request } = input;
      const reply = await runMessagingAction(context, botId, { op: "allow", ...request }, signal);
      if (reply.op !== "allow") throw new BindingError("mismatch");
      if (reply.ok) requestsChanged(context.db);
      return { ok: reply.ok };
    }),

  /** Puts a request aside for everyone until Hermes lets it go (an hour). */
  dismiss: superadminProcedure
    .input(requestInputSchema)
    .output(turnOffResultSchema)
    .handler(async ({ input, context, signal }) => {
      const { botId, ...request } = input;
      const reply = await runMessagingAction(context, botId, { op: "dismiss", ...request }, signal);
      if (reply.op !== "dismiss") throw new BindingError("mismatch");
      requestsChanged(context.db);
      return { ok: true as const };
    }),

  /** Stops letting someone in on one platform; they would have to ask again. */
  revoke: superadminProcedure
    .input(revokeInputSchema)
    .output(allowResultSchema)
    .handler(async ({ input, context, signal }) => {
      const { botId, ...person } = input;
      const reply = await runMessagingAction(context, botId, { op: "revoke", ...person }, signal);
      if (reply.op !== "revoke") throw new BindingError("mismatch");
      if (reply.ok) requestsChanged(context.db);
      return { ok: reply.ok };
    }),
};
