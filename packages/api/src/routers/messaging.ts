import { messaging, pairing, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { botIdOf, profileName } from "../company/identity";
import type { Context } from "../context";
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
  type Channel,
  type ChannelCheck,
  type ChannelId,
  type Platform,
  type PlatformSaveResult,
  type TelegramSetup,
  type WhatsAppLink,
  type WhatsAppMode,
} from "../schemas/messaging";
import { secretRefusal } from "../schemas/secret";

// Setting a channel up, restarting messaging and deciding who may message a Bot are the
// superadmin's: a channel lets people outside Novogent reach a Bot, with its tools and memory, so
// the person who runs the installation decides. Every signed-in person sees how channels stand.

const botInputSchema = z.object({ botId: botIdSchema });

/** When each Bot last had a channel saved that the running gateway has not picked up. */
const savedAt = new WeakMap<HermesHub, Map<string, number>>();
/** When this server last restarted each Bot's messaging. */
const restartedAt = new WeakMap<HermesHub, Map<string, number>>();
const marks = (store: WeakMap<HermesHub, Map<string, number>>, hub: HermesHub) => {
  let found = store.get(hub);
  if (!found) {
    found = new Map();
    store.set(hub, found);
  }
  return found;
};

const STARTING = new Set(["pending_restart", "connecting", "starting", "retrying", "draining"]);

/** One channel in Novogent's terms, from Hermes's card, its gateway's own state and Novogent's notes. */
export function toChannel(
  id: ChannelId,
  report: messaging.ChannelReport | null,
  gateway: messaging.GatewayReport,
  memory: messaging.ChannelMemory,
): Channel {
  const base: Channel = {
    state: "off",
    problem: null,
    shared: report?.shared ?? false,
    username: null,
    mode: null,
    account: null,
  };
  if (!report) return base;
  const mode = report.whatsappMode;
  // Hermes calls a linked WhatsApp "not configured" on a Bot other than the main one (it has no
  // required key to look for), so a saved mode means it is set up.
  if (!report.enabled || (!report.configured && mode === null)) return base;
  const details: Partial<Channel> =
    id === "telegram"
      ? { username: memory.telegramUsername }
      : {
          mode: mode === "bot" ? "spare" : mode === "self-chat" ? "self" : null,
          account: memory.whatsappAccount,
        };
  let state = report.state;
  if (state === "not_configured" && mode !== null) {
    state = gateway.platforms[id]?.state ?? (report.gatewayRunning ? null : "gateway_stopped");
  }
  const errorCode = report.errorCode ?? gateway.platforms[id]?.errorCode ?? null;
  if (state === "connected") return { ...base, ...details, state: "on" };
  if (state === null || STARTING.has(state)) return { ...base, ...details, state: "starting" };
  const problem: Channel["problem"] =
    state === "gateway_stopped"
      ? "gateway_off"
      : state === "startup_failed"
        ? "startup_failed"
        : /unpaired/.test(errorCode ?? "") || /unpaired/.test(state)
          ? "unlinked"
          : "not_answering";
  return { ...base, ...details, state: "problem", problem };
}

const toTelegramSetup = (setup: messaging.TelegramSetup): TelegramSetup => ({
  phase: setup.phase,
  link: setup.link,
  qr: setup.qr,
  expiresAt: setup.expiresAt,
  username: setup.username,
  failure: setup.failure,
  restart: setup.restart,
});

const fromMode = (mode: WhatsAppMode): messaging.WhatsAppMode =>
  mode === "self" ? "self-chat" : "bot";

const toWhatsAppLink = (link: messaging.WhatsAppLink): WhatsAppLink => ({
  phase: link.phase,
  mode: link.mode === "self-chat" ? "self" : "spare",
  qr: link.qr,
  expiresAt: link.expiresAt,
  account: link.account,
  failure: link.failure,
  restart: link.restart,
});

/**
 * Platforms the Bot's Messaging page does not set up from Hermes's fields: Telegram and WhatsApp
 * have their own guided setups; the relay belongs to the team gateway, webhooks to routines, and
 * the API server would open a way to the Bot past Novogent's sign-in.
 */
const NOT_LISTED = new Set([
  "telegram",
  "whatsapp",
  "relay",
  "webhook",
  "msgraph_webhook",
  "api_server",
]);

/** An address only when it is a web page, so a page never links anything else Hermes reports. */
const webAddress = (value: string | null): string | null => {
  if (!value || !URL.canParse(value)) return null;
  return new URL(value).protocol === "https:" ? value : null;
};

/** A platform in Novogent's terms; its settings only for the person who may change them. */
export function toPlatform(
  report: messaging.PlatformReport,
  gateway: messaging.GatewayReport,
  canManage: boolean,
): Platform {
  const state = report.state ?? gateway.platforms[report.id]?.state ?? null;
  const base = {
    id: report.id,
    name: report.name,
    description: report.description,
    guide: webAddress(report.guide),
    configured: report.configured,
    shared: report.shared,
    hermesSays: null,
    homeChannel: report.homeChannel,
    problem: null,
    fields: canManage
      ? report.fields.map((field) => ({ ...field, url: webAddress(field.url) }))
      : [],
  };
  if (!report.enabled) return { ...base, state: "off" };
  if (!report.configured) return { ...base, state: "incomplete" };
  if (state === "connected") return { ...base, state: "on" };
  if (state === null || STARTING.has(state)) return { ...base, state: "starting" };
  return {
    ...base,
    state: "problem",
    hermesSays: report.errorMessage,
    problem:
      state === "gateway_stopped"
        ? "gateway_off"
        : state === "startup_failed"
          ? "startup_failed"
          : "not_answering",
  };
}

/**
 * The setting Hermes's refusal concerns: the one it names by key or by label, or the only one
 * sent. Hermes names neither for some refusals, and those belong to the whole form.
 */
export function refusedField(
  detail: string,
  sent: readonly string[],
  fields: readonly messaging.PlatformField[],
): string | null {
  const byKey = sent.find((key) => detail.includes(key));
  if (byKey) return byKey;
  const lower = detail.toLowerCase();
  const byLabel = fields.find(
    (field) => sent.includes(field.key) && lower.includes(field.label.toLowerCase()),
  );
  if (byLabel) return byLabel.key;
  return sent.length === 1 ? (sent[0] ?? null) : null;
}

/** Hermes's check in Novogent's words, without Hermes's English message. */
export function toCheck(check: messaging.ChannelCheck): ChannelCheck {
  if (check.ok) {
    const posture = check.posture;
    return {
      verdict:
        posture === "open"
          ? "open"
          : posture === "allowlist"
            ? "listed"
            : posture === "pairing"
              ? "paired"
              : posture === "deny_all"
                ? "nobody"
                : "connected",
    };
  }
  switch (check.state) {
    case "disabled":
      return { verdict: "off" };
    case "not_configured":
      return { verdict: "incomplete" };
    case "gateway_stopped":
      return { verdict: "gateway_off" };
    case "pending_restart":
    case "connecting":
    case "starting":
    case "retrying":
    case null:
      return { verdict: "not_yet" };
    default:
      return { verdict: "failing" };
  }
}

/** A waiting request as clients know it. */
export const toRequest = (hub: HermesHub, request: pairing.PairingRequest): AccessRequest => ({
  botId: botIdOf(hub, request.profile),
  platform: request.platform,
  requestId: request.requestId,
  userName: request.userName,
  userId: request.userId,
  at: request.at,
});

/**
 * The settings among `keys` a Bot may not fill: those Hermes declares a password, and any it does
 * not declare, whose secrecy cannot be told. A list or a home channel stays the Bot's to set.
 */
async function botSecrets(
  hub: HermesHub,
  profile: string,
  platform: string,
  keys: readonly string[],
): Promise<string[]> {
  if (keys.length === 0) return [];
  const fields = await messaging.readPlatforms(hub, profile).then(
    (all) => all.find((each) => each.id === platform)?.fields ?? [],
    () => [],
  );
  const open = new Set(fields.filter((field) => !field.secret).map((field) => field.key));
  return keys.filter((key) => !open.has(key));
}

/** Restarts messaging when the running gateway did not pick a change up by itself. */
async function restartUnlessServed(hub: HermesHub, botId: string, hotServed: boolean) {
  if (hotServed) return;
  await messaging.restartGateway(hub, profileName(hub, botId));
  marks(restartedAt, hub).set(botId, Date.now());
}

async function channelOwner(context: Context, botId: string) {
  const hub = await context.hermes(botId);
  return { hub, profile: profileName(hub, botId) };
}

export const messagingRouter = {
  /** How the Bot's Telegram and WhatsApp stand, and whether messaging runs for it. */
  overview: protectedProcedure
    .input(botInputSchema)
    .output(messagingOverviewSchema)
    .handler(async ({ input, context }) => {
      const { hub, profile } = await channelOwner(context, input.botId);
      const [platforms, gateway, memory] = await Promise.all([
        messaging.readPlatforms(hub, profile),
        messaging.readGateway(hub, profile),
        messaging.readChannelMemory(hub, profile),
      ]);
      const canManage = context.person?.superadmin === true;
      const reports = messaging.channelsOf(platforms);
      const telegram = toChannel("telegram", reports.telegram, gateway, memory);
      const whatsapp = toChannel("whatsapp", reports.whatsapp, gateway, memory);
      const others = platforms
        .filter((platform) => !NOT_LISTED.has(platform.id))
        .map((platform) => toPlatform(platform, gateway, canManage));
      const setups = messaging.channelSetups(hub);
      const tg = setups.telegram.get(profile);
      const wa = setups.whatsapp.get(profile);
      const saved = Math.max(
        marks(savedAt, hub).get(input.botId) ?? 0,
        tg?.restart === "needed" ? tg.updatedAt : 0,
        wa?.restart === "needed" ? wa.updatedAt : 0,
      );
      const restarted = marks(restartedAt, hub).get(input.botId) ?? 0;
      const settling = [telegram, whatsapp, ...others].some(
        (channel) => channel.state === "starting",
      );
      return {
        canManage,
        gateway: gateway.running ? ("running" as const) : ("stopped" as const),
        restartNeeded: saved > restarted && settling,
        channels: { telegram, whatsapp },
        platforms: others,
      };
    }),

  /** The Bot's setups in flight; the superadmin's only, since a code lets its scanner in. */
  setups: protectedProcedure
    .input(setupsInputSchema)
    .output(channelSetupsSchema)
    .handler(async ({ input, context }) => {
      if (context.person?.superadmin !== true) return { telegram: null, whatsapp: null };
      const { hub, profile } = await channelOwner(context, input.botId);
      const setups = messaging.channelSetups(hub);
      const telegram = setups.telegram.get(profile);
      const whatsapp = setups.whatsapp.get(profile, input.watching);
      return {
        telegram: telegram ? toTelegramSetup(telegram) : null,
        whatsapp: whatsapp ? toWhatsAppLink(whatsapp) : null,
      };
    }),

  /** A fresh Telegram code for the Bot; this server sees the setup through from there. */
  telegramStart: superadminProcedure
    .input(telegramStartInputSchema)
    .output(telegramStartResultSchema)
    .handler(async ({ input, context }) => {
      const { hub, profile } = await channelOwner(context, input.botId);
      const setups = messaging.channelSetups(hub);
      try {
        const setup = await setups.telegram.start(profile, input.name);
        return { ok: true as const, setup: toTelegramSetup(setup) };
      } catch (error) {
        if (error instanceof messaging.TelegramStartError) {
          return { ok: false as const, reason: error.reason };
        }
        throw error;
      }
    }),

  /** Stops waiting for Telegram, or puts a finished setup away. */
  telegramCancel: superadminProcedure
    .input(botInputSchema)
    .output(turnOffResultSchema)
    .handler(async ({ input, context }) => {
      const { hub, profile } = await channelOwner(context, input.botId);
      messaging.channelSetups(hub).telegram.cancel(profile);
      return { ok: true as const };
    }),

  /**
   * Links a Telegram bot the person already has. The token goes to Hermes only: it is never
   * logged, stored here or sent back.
   */
  telegramLink: superadminProcedure
    .input(telegramLinkInputSchema)
    .output(telegramLinkResultSchema)
    .handler(async ({ input, context }) => {
      const { hub, profile } = await channelOwner(context, input.botId);
      try {
        const { hotServed } = await messaging.linkTelegramBot(hub, profile, input.token);
        if (hotServed) return { ok: true as const, restart: "none" as const };
        marks(savedAt, hub).set(input.botId, Date.now());
        return { ok: true as const, restart: "needed" as const };
      } catch (error) {
        if (error instanceof messaging.ChannelValueRefused) {
          return { ok: false as const, reason: "refused" as const };
        }
        throw error;
      }
    }),

  /** Shows a WhatsApp code for the Bot and sees the link through. */
  whatsAppStart: superadminProcedure
    .input(whatsAppStartInputSchema)
    .output(whatsAppLinkSchema)
    .handler(async ({ input, context }) => {
      const { hub, profile } = await channelOwner(context, input.botId);
      const setups = messaging.channelSetups(hub);
      return toWhatsAppLink(setups.whatsapp.start(profile, fromMode(input.mode), input.fresh));
    }),

  /** Stops showing a WhatsApp code (Hermes stops its bridge), or puts a finished link away. */
  whatsAppCancel: superadminProcedure
    .input(botInputSchema)
    .output(turnOffResultSchema)
    .handler(async ({ input, context }) => {
      const { hub, profile } = await channelOwner(context, input.botId);
      messaging.channelSetups(hub).whatsapp.cancel(profile);
      return { ok: true as const };
    }),

  /** Hermes's own check of one channel or platform. */
  check: protectedProcedure
    .input(checkInputSchema)
    .output(channelCheckSchema)
    .handler(async ({ input, context }) => {
      const { hub, profile } = await channelOwner(context, input.botId);
      return toCheck(await messaging.checkChannel(hub, profile, input.channel));
    }),

  /**
   * Turns a channel off for the Bot and removes its settings, restarting messaging when the
   * running gateway would otherwise keep answering there.
   */
  turnOff: superadminProcedure
    .input(channelInputSchema)
    .output(turnOffResultSchema)
    .handler(async ({ input, context }) => {
      const { hub, profile } = await channelOwner(context, input.botId);
      const setups = messaging.channelSetups(hub);
      if (input.channel === "telegram") setups.telegram.cancel(profile);
      else setups.whatsapp.cancel(profile);
      const { hotServed } = await messaging.turnOffChannel(hub, profile, input.channel);
      await restartUnlessServed(hub, input.botId, hotServed);
      return { ok: true as const };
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
    .handler(async ({ input, context }): Promise<PlatformSaveResult> => {
      if (NOT_LISTED.has(input.platform)) {
        throw new ORPCError("BAD_REQUEST", { message: "Not set up from its fields" });
      }
      const { hub, profile } = await channelOwner(context, input.botId);
      if (context.actor.kind === "bot") {
        const kept = await botSecrets(hub, profile, input.platform, Object.keys(input.values));
        if (kept.length > 0)
          throw new ORPCError("BAD_REQUEST", {
            message: secretRefusal(kept.map((key) => `values.${key}`)),
          });
      }
      try {
        const { hotServed } = await messaging.savePlatform(hub, profile, input.platform, {
          enabled: input.enabled,
          env: input.values,
          clear: input.clear,
        });
        if (input.enabled === false) {
          await restartUnlessServed(hub, input.botId, hotServed);
          return { ok: true, restart: "none" };
        }
        if (hotServed) return { ok: true, restart: "none" };
        marks(savedAt, hub).set(input.botId, Date.now());
        return { ok: true, restart: "needed" };
      } catch (error) {
        if (!(error instanceof messaging.ChannelValueRefused)) throw error;
        const sent = [...Object.keys(input.values), ...input.clear];
        const fields = await messaging.readPlatforms(hub, profile).then(
          (all) => all.find((platform) => platform.id === input.platform)?.fields ?? [],
          () => [],
        );
        return {
          ok: false,
          field: refusedField(error.detail, sent, fields),
          message: error.detail,
        };
      }
    }),

  /** Starts the Bot's messaging when Hermes reports it stopped; waits for it to come up. */
  startGateway: superadminProcedure
    .input(botInputSchema)
    .output(gatewayResultSchema)
    .handler(async ({ input, context }) => {
      const { hub, profile } = await channelOwner(context, input.botId);
      return { running: await messaging.startGateway(hub, profile) };
    }),

  /** Restarts messaging now so a saved channel is picked up; work in progress is interrupted. */
  restartGateway: superadminProcedure
    .input(botInputSchema)
    .output(turnOffResultSchema)
    .handler(async ({ input, context }) => {
      const hub = await context.hermes(input.botId);
      await restartUnlessServed(hub, input.botId, false);
      return { ok: true as const };
    }),

  /** Everyone waiting to message any Bot, newest first, without the ones put aside. */
  requests: superadminProcedure.output(accessRequestsSchema).handler(async ({ context }) => {
    const hub = await context.hermes();
    const watch = pairing.pairingWatch(hub);
    return (await watch.current()).map((request) => toRequest(hub, request));
  }),

  /** Who is asking to message the Bot and who it answers, on every platform. */
  people: superadminProcedure
    .input(botInputSchema)
    .output(peopleSchema)
    .handler(async ({ input, context }) => {
      const { hub, profile } = await channelOwner(context, input.botId);
      const lists = await pairing.readPairing(hub, profile);
      return {
        pending: pairing
          .pairingWatch(hub)
          .withoutDismissed(lists.pending)
          .map((request) => toRequest(hub, request)),
        allowed: lists.approved,
      };
    }),

  /** Lets someone in; they can message the Bot at once. `ok: false` when the request ran out. */
  allow: superadminProcedure
    .input(requestInputSchema)
    .output(allowResultSchema)
    .handler(async ({ input, context }) => {
      const { hub, profile } = await channelOwner(context, input.botId);
      const ok = await pairing.approve(hub, profile, input.platform, input.requestId);
      void pairing
        .pairingWatch(hub)
        .refresh()
        .catch(() => undefined);
      return { ok };
    }),

  /** Puts a request aside for everyone until Hermes lets it go (an hour). */
  dismiss: superadminProcedure
    .input(requestInputSchema)
    .output(turnOffResultSchema)
    .handler(async ({ input, context }) => {
      const { hub, profile } = await channelOwner(context, input.botId);
      pairing.pairingWatch(hub).dismiss({
        profile,
        platform: input.platform,
        requestId: input.requestId,
      });
      return { ok: true as const };
    }),

  /** Stops letting someone in on one platform; they would have to ask again. */
  revoke: superadminProcedure
    .input(revokeInputSchema)
    .output(allowResultSchema)
    .handler(async ({ input, context }) => {
      const { hub, profile } = await channelOwner(context, input.botId);
      return { ok: await pairing.revoke(hub, profile, input.platform, input.userId) };
    }),
};
