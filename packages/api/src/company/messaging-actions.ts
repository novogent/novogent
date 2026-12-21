import { messaging, pairing, type BotConnection, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import {
  accessRequestSchema,
  allowedPersonSchema,
  channelCheckSchema,
  channelInputSchema,
  checkInputSchema,
  messagingOverviewSchema,
  platformSaveInputSchema,
  platformSaveResultSchema,
  requestInputSchema,
  revokeInputSchema,
  telegramLinkInputSchema,
  telegramLinkResultSchema,
  type Channel,
  type ChannelCheck,
  type ChannelId,
  type Platform,
} from "../schemas/messaging";
import { BindingError } from "./bindings";

const request = requestInputSchema.omit({ botId: true }).strict();
export const messagingAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("overview"), canManage: z.boolean() }),
  telegramLinkInputSchema
    .omit({ botId: true })
    .strict()
    .extend({ op: z.literal("telegramLink") }),
  checkInputSchema
    .omit({ botId: true })
    .strict()
    .extend({ op: z.literal("check") }),
  channelInputSchema
    .omit({ botId: true })
    .strict()
    .extend({ op: z.literal("turnOff") }),
  platformSaveInputSchema
    .omit({ botId: true })
    .strict()
    .extend({
      op: z.literal("savePlatform"),
      actor: z.enum(["person", "bot"]),
    }),
  z.strictObject({ op: z.literal("startGateway") }),
  z.strictObject({ op: z.literal("restartGateway") }),
  z.strictObject({ op: z.literal("requests") }),
  z.strictObject({ op: z.literal("people") }),
  request.extend({ op: z.literal("allow") }),
  request.extend({ op: z.literal("dismiss") }),
  revokeInputSchema
    .omit({ botId: true })
    .strict()
    .extend({ op: z.literal("revoke") }),
]);
export type MessagingAction = z.infer<typeof messagingAction>;

const pending = z.array(accessRequestSchema.omit({ botId: true }).strict());
const visibleOverview = messagingOverviewSchema
  .strict()
  .refine(({ canManage, platforms }) =>
    platforms.every(({ fields }) =>
      canManage
        ? fields.every((field) => field.value === null || (field.list && !field.secret))
        : fields.length === 0,
    ),
  );
const saveResult = z.union([
  platformSaveResultSchema,
  z.strictObject({ status: z.literal("secret"), keys: platformSaveInputSchema.shape.clear }),
  z.strictObject({ status: z.literal("notListed") }),
]);
export const messagingResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("overview"), overview: visibleOverview }),
  z.strictObject({ op: z.literal("telegramLink"), result: telegramLinkResultSchema }),
  z.strictObject({ op: z.literal("check"), ...channelCheckSchema.shape }),
  z.strictObject({ op: z.literal("turnOff") }),
  z.strictObject({ op: z.literal("savePlatform"), result: saveResult }),
  z.strictObject({ op: z.literal("startGateway"), running: z.boolean() }),
  z.strictObject({ op: z.literal("restartGateway") }),
  z.strictObject({ op: z.literal("requests"), pending }),
  z.strictObject({
    op: z.literal("people"),
    pending,
    allowed: z.array(allowedPersonSchema.strict()),
  }),
  z.strictObject({ op: z.literal("allow"), ok: z.boolean() }),
  z.strictObject({ op: z.literal("dismiss") }),
  z.strictObject({ op: z.literal("revoke"), ok: z.boolean() }),
]);
export type MessagingResult = z.infer<typeof messagingResult>;

// A retired profile's replacement must not inherit its restart prompt.
const savedAt = new WeakMap<BotConnection, number>();
const restartedAt = new WeakMap<BotConnection, number>();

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

async function overview(hub: HermesHub, bot: BotConnection, canManage: boolean) {
  const { profile } = bot;
  const [platforms, gateway, memory] = await Promise.all([
    messaging.readPlatforms(hub, profile),
    messaging.readGateway(hub, profile),
    messaging.readChannelMemory(hub, profile),
  ]);
  const reports = messaging.channelsOf(platforms);
  const telegram = toChannel("telegram", reports.telegram, gateway, memory);
  const whatsapp = toChannel("whatsapp", reports.whatsapp, gateway, memory);
  const others = platforms
    .filter((platform) => !NOT_LISTED.has(platform.id))
    .map((platform) => toPlatform(platform, gateway, canManage));
  const setups = hub.channelSetups;
  const tg = setups.telegram.get(profile);
  const wa = setups.whatsapp.get(profile);
  const saved = Math.max(
    savedAt.get(bot) ?? 0,
    tg?.restart === "needed" ? tg.updatedAt : 0,
    wa?.restart === "needed" ? wa.updatedAt : 0,
  );
  const restarted = restartedAt.get(bot) ?? 0;
  const settling = [telegram, whatsapp, ...others].some((channel) => channel.state === "starting");
  return {
    canManage,
    gateway: gateway.running ? ("running" as const) : ("stopped" as const),
    restartNeeded: saved > restarted && settling,
    channels: { telegram, whatsapp },
    platforms: others,
  };
}

function requireCurrent(hub: HermesHub, bot: BotConnection, lifetime?: AbortSignal) {
  if (lifetime?.aborted || !hub.isCurrent(bot)) throw new BindingError("changed");
}

async function restart(hub: HermesHub, bot: BotConnection, lifetime?: AbortSignal) {
  requireCurrent(hub, bot, lifetime);
  await messaging.restartGateway(hub, bot.profile);
  restartedAt.set(bot, Date.now());
}

function saved(bot: BotConnection, hotServed: boolean) {
  if (!hotServed) savedAt.set(bot, Date.now());
  return { ok: true, restart: hotServed ? "none" : "needed" } as const;
}

async function savePlatform(
  hub: HermesHub,
  bot: BotConnection,
  action: Extract<MessagingAction, { op: "savePlatform" }>,
  lifetime?: AbortSignal,
): Promise<z.infer<typeof saveResult>> {
  const { platform, values, clear, enabled } = action;
  if (NOT_LISTED.has(platform)) return { status: "notListed" };
  const keys = Object.keys(values);
  if (action.actor === "bot") {
    const kept = await botSecrets(hub, bot.profile, platform, keys);
    if (kept.length) return { status: "secret", keys: kept };
  }
  requireCurrent(hub, bot, lifetime);
  try {
    const { hotServed } = await messaging.savePlatform(hub, bot.profile, platform, {
      enabled,
      env: values,
      clear,
    });
    if (enabled === false && !hotServed) await restart(hub, bot, lifetime);
    return saved(bot, hotServed || enabled === false);
  } catch (error) {
    if (!(error instanceof messaging.ChannelValueRefused)) throw error;
    requireCurrent(hub, bot, lifetime);
    const fields = await messaging.readPlatforms(hub, bot.profile).then(
      (all) => all.find((row) => row.id === platform)?.fields ?? [],
      () => [],
    );
    // A provider can quote a submitted credential in its refusal.
    const message = Object.values(values)
      .sort((a, b) => b.length - a.length)
      .reduce((text, value) => text.replaceAll(value, "[value]"), error.detail);
    return {
      ok: false,
      field: refusedField(error.detail, [...keys, ...clear], fields),
      message,
    };
  }
}

export async function executeMessaging(
  hub: HermesHub,
  profile: string,
  action: MessagingAction,
  lifetime?: AbortSignal,
): Promise<MessagingResult> {
  const { op } = action;
  try {
    const bot = hub.bot(profile);
    requireCurrent(hub, bot, lifetime);
    switch (op) {
      case "overview":
        return { op, overview: await overview(hub, bot, action.canManage) };
      case "telegramLink": {
        const { hotServed } = await messaging.linkTelegramBot(hub, profile, action.token);
        return { op, result: saved(bot, hotServed) };
      }
      case "check":
        return { op, ...toCheck(await messaging.checkChannel(hub, profile, action.channel)) };
      case "turnOff": {
        hub.channelSetups[action.channel].cancel(profile);
        const { hotServed } = await messaging.turnOffChannel(hub, profile, action.channel);
        if (!hotServed) await restart(hub, bot, lifetime);
        return { op };
      }
      case "savePlatform":
        return { op, result: await savePlatform(hub, bot, action, lifetime) };
      case "startGateway":
        return { op, running: await messaging.startGateway(hub, profile) };
      case "restartGateway":
        await restart(hub, bot, lifetime);
        return { op };
      case "requests":
      case "people": {
        const lists = await pairing.readPairing(hub, profile);
        const waiting = pairing
          .pairingWatch(hub)
          .withoutDismissed(lists.pending.filter((row) => row.profile === profile))
          .map(({ platform, requestId, userName, userId, at }) => ({
            platform,
            requestId,
            userName,
            userId,
            at,
          }));
        return op === "requests"
          ? { op, pending: waiting }
          : { op, pending: waiting, allowed: lists.approved };
      }
      case "allow":
        return { op, ok: await pairing.approve(hub, profile, action.platform, action.requestId) };
      case "dismiss":
        pairing.pairingWatch(hub).dismiss({
          profile,
          platform: action.platform,
          requestId: action.requestId,
        });
        return { op };
      case "revoke":
        return { op, ok: await pairing.revoke(hub, profile, action.platform, action.userId) };
    }
  } catch (error) {
    if (op === "telegramLink" && error instanceof messaging.ChannelValueRefused) {
      return { op, result: { ok: false, reason: "refused" } };
    }
    if (error instanceof BindingError) throw error;
    throw new BindingError("unreachable");
  }
}
