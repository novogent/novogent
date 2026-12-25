import {
  channelRules,
  mailSenders,
  messaging,
  pairing,
  type BotConnection,
  type HermesHub,
} from "@novogent/hermes";
import { z } from "zod";

import {
  accessRequestSchema,
  allowedPersonSchema,
  channelCheckSchema,
  channelInputSchema,
  channelRulesInputSchema,
  channelRulesSchema,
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
import { namesAddress } from "./saved-address";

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
    .extend({ op: z.literal("check"), canManage: z.boolean() }),
  channelInputSchema
    .omit({ botId: true })
    .strict()
    .extend({ op: z.literal("turnOff") }),
  // Whose an account is stays with the company; the Bot's host only learns who decides.
  platformSaveInputSchema
    .omit({ botId: true, mine: true })
    .strict()
    .extend({
      op: z.literal("savePlatform"),
      actor: z.enum(["person", "bot"]),
      /** The company confirmed that the Bot keeps its people apart, for a change that lets some in. */
      apart: z.boolean().default(false),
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
  z.strictObject({ op: z.literal("limitSenders") }),
]);
export type MessagingAction = z.infer<typeof messagingAction>;

const pending = z.array(accessRequestSchema.omit({ botId: true }).strict());
const visibleOverview = messagingOverviewSchema
  .omit({ accounts: true, provesSender: true })
  .strict()
  .refine(
    ({ canManage, platforms, owners, rules }) =>
      (canManage || Object.keys(owners).length + Object.keys(rules).length === 0) &&
      platforms.every(({ fields }) =>
        canManage
          ? fields.every((field) => field.value === null || (field.list && !field.secret))
          : fields.length === 0,
      ),
  );
/** Who may run every command there since the change and could not before, or the other way round. */
const ownerChanges = z
  .array(z.strictObject({ id: revokeInputSchema.shape.userId, named: z.boolean() }))
  .min(1)
  .optional();
/** The rules a change left other than they were, with what each said before. */
const ruleValue = z.union(Object.values(channelRulesSchema.shape));
const ruleChanges = z
  .array(
    z.strictObject({
      rule: channelRulesInputSchema.keyof(),
      before: ruleValue,
      after: ruleValue,
    }),
  )
  .min(1)
  .optional();
const [savedSchema, refusedSchema] = platformSaveResultSchema.options;
const saveResult = z.union([
  savedSchema.strict().extend({ owners: ownerChanges, rules: ruleChanges }),
  refusedSchema,
  z.strictObject({ status: z.literal("secret"), keys: platformSaveInputSchema.shape.clear }),
  z.strictObject({ status: z.literal("ownDevice") }),
  z.strictObject({ status: z.literal("notListed") }),
  /** Nothing was written: the change lets people in, and `apart` did not say they are kept apart. */
  z.strictObject({ status: z.literal("letsIn") }),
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
  z.strictObject({ op: z.literal("revoke"), ok: z.boolean(), owners: ownerChanges }),
  z.strictObject({ op: z.literal("limitSenders") }),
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

const isChannel = (platform: string): boolean =>
  messaging.CHANNELS.some((channel) => channel === platform);

/**
 * Platforms whose sender proves nothing: anyone takes an IRC nickname, and on ntfy everyone who
 * knows the topic is the same sender. Whoever is let in is let in for all of them, so Novogent
 * neither sets one up nor lets anyone in on it; one that is on can still be turned off.
 */
const UNPROVEN_SENDERS = new Set(["irc", "ntfy"]);

/** The credentials A2A knows a caller by; with none, every program on this computer starts turns. */
const A2A_TOKENS = ["A2A_BEARER_TOKEN", "A2A_PEER_TOKENS"] as const;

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
    // Hermes lets a variable win over the rule a person chose, so the rules' own are no field.
    fields: canManage
      ? report.fields
          .filter((field) => !channelRules.ruleVariables(report.id).includes(field.key))
          .map((field) => ({ ...field, url: webAddress(field.url) }))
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

/** What a Bot fills itself: where it posts, what it is called there and how it answers. */
const BOT_FIELD =
  /_(HOME_CHANNEL(_NAME|_THREAD_ID)?|HOME_ADDRESS|NICKNAME|AGENT_NAME|REPLY_MODE|REPLY_TO_MODE|REPLY_IN_THREAD|REQUIRE_MENTION|AUTO_THREAD|MARKDOWN)$/;

/** The rules a Bot sets itself: what it answers unasked, never where it may be heard or by whom. */
const BOT_RULES = new Set(["mention", "free"]);

/**
 * Why a Bot's change is refused; null for one it may make. It fills only `BOT_FIELD`'s settings that
 * Hermes declares and calls no password: any other holds a credential, the address it is sent to, a
 * program or a path on the server, or who is let in. It removes those and a credential, which only
 * takes access away; without a list or a policy, a platform could let more people in.
 */
async function botRefusal(
  hub: HermesHub,
  profile: string,
  platform: string,
  keys: readonly string[],
  clear: readonly string[],
): Promise<Extract<z.infer<typeof saveResult>, { status: "secret" | "ownDevice" }> | null> {
  if (keys.length + clear.length === 0) return null;
  const report = await reportOf(hub, profile, platform).catch(() => null);
  const declared = new Map(report?.fields.map((field) => [field.key, field]));
  const kept = keys.filter((key) => declared.get(key)?.secret !== false || !BOT_FIELD.test(key));
  if (kept.length) return { status: "secret", keys: kept };
  const mayClear = (key: string) => declared.get(key)?.secret === true || BOT_FIELD.test(key);
  return clear.every(mayClear) ? null : { status: "ownDevice" };
}

const reportOf = async (hub: HermesHub, profile: string, platform: string) =>
  (await messaging.readPlatforms(hub, profile)).find((each) => each.id === platform) ?? null;

/** Whether `key` says where the platform's credentials are sent; a home channel can hold a link. */
const isAddress = (key: string, value?: string) => !BOT_FIELD.test(key) && namesAddress(key, value);

/**
 * The saved credentials a change would send to another address than the one they were typed for:
 * Hermes keeps each setting apart and signs in at the new address with the old credential.
 */
function outdatedSecrets(
  fields: readonly messaging.PlatformField[],
  values: Readonly<Record<string, string>>,
  clear: readonly string[],
): messaging.PlatformField[] {
  const changed = [...Object.keys(values), ...clear];
  const moved = fields.some(
    ({ key, secret }) => !secret && changed.includes(key) && isAddress(key, values[key]),
  );
  return moved
    ? fields.filter(({ key, secret, set }) => secret && set && !changed.includes(key))
    : [];
}

/**
 * Whether a change can leave somebody outside talking to the Bot: it turns the platform on, or
 * changes who gets in or how it signs in on one that is on afterwards. A setting a Bot may fill and
 * a removed credential let nobody in. Discord answers everybody in the channels it is held to when it
 * has no list of people, so naming one there lets them in.
 */
function letsIn(
  { platform, values, clear, enabled, rules }: Extract<MessagingAction, { op: "savePlatform" }>,
  report: messaging.PlatformReport | null,
): boolean {
  if (enabled !== undefined) return enabled;
  if (platform === "discord" && rules?.allowed?.length) return true;
  const fields = report?.fields ?? [];
  const isSecret = (key: string) => fields.some((field) => field.key === key && field.secret);
  const opening = [...Object.keys(values), ...clear.filter((key) => !isSecret(key))];
  if (opening.every((key) => BOT_FIELD.test(key))) return false;
  if (!report || report.enabled) return true;
  // Hermes turns a platform on by itself once it has all it requires, unless a switch says off;
  // one that has all of it and is off was switched off.
  return (
    !report.configured &&
    fields.every(
      ({ key, required, set }) => !required || values[key] || (set && !clear.includes(key)),
    )
  );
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
    .filter(({ id, enabled }) => !NOT_LISTED.has(id) && (enabled || !UNPROVEN_SENDERS.has(id)))
    .map((platform) =>
      toPlatform(platform, gateway, canManage && !UNPROVEN_SENDERS.has(platform.id)),
    );
  const setups = hub.channelSetups;
  const tg = setups.telegram.get(profile);
  const wa = setups.whatsapp.get(profile);
  const saved = Math.max(
    savedAt.get(bot) ?? 0,
    tg?.restart === "needed" ? tg.updatedAt : 0,
    wa?.restart === "needed" ? wa.updatedAt : 0,
  );
  const restarted = restartedAt.get(bot) ?? 0;
  const mail = others.find(({ id, state }) => id === mailSenders.EMAIL && state === "on");
  // Hermes says it is connected, so only the plugin's word shows that no mail gets through.
  if (mail && (await mailSenders.dropsAllMail(hub, profile).catch(() => false)))
    mail.dropsAllMail = true;
  const settling = [telegram, whatsapp, ...others].some((channel) => channel.state === "starting");
  const ids = [...messaging.CHANNELS, ...others.map(({ id }) => id)];
  const inUse = platforms.filter(({ id, enabled }) => enabled && ids.includes(id));
  const [owners, rules] = canManage
    ? await Promise.all([
        messaging.readOwners(hub, profile, ids),
        channelRules.readRules(
          hub,
          profile,
          // In the person's own WhatsApp chat nobody else ever writes.
          inUse.flatMap(({ id }) => (id === "whatsapp" && whatsapp.mode === "self" ? [] : [id])),
        ),
      ])
    : [{}, {}];
  return {
    canManage,
    gateway: gateway.running ? ("running" as const) : ("stopped" as const),
    restartNeeded: saved > restarted && settling,
    channels: { telegram, whatsapp },
    platforms: others,
    owners,
    rules,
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

/**
 * After a save of the email account, finds the name its mail server signs with, unless the change
 * itself named or removed one. The save stands when the mailbox cannot be read: the page then says
 * that no mail gets through, and a check looks again. True when nothing waits for a restart.
 */
async function learnAfterSave(
  hub: HermesHub,
  bot: BotConnection,
  { platform, enabled, values, clear }: Extract<MessagingAction, { op: "savePlatform" }>,
  lifetime?: AbortSignal,
): Promise<boolean> {
  const changed = [...Object.keys(values), ...clear];
  const touched = enabled === true || changed.some((key) => !BOT_FIELD.test(key));
  if (platform !== mailSenders.EMAIL || enabled === false || !touched) return true;
  if (changed.includes(mailSenders.MAIL_SERVER_KEY)) return true;
  requireCurrent(hub, bot, lifetime);
  const moved = changed.some((key) => mailSenders.MAIL_ACCOUNT_KEYS.includes(key));
  return mailSenders.learnMailServer(hub, bot.profile, moved).then(
    ({ hotServed }) => hotServed,
    () => true,
  );
}

async function check(
  hub: HermesHub,
  bot: BotConnection,
  { channel, canManage }: Extract<MessagingAction, { op: "check" }>,
): Promise<ChannelCheck> {
  const found = toCheck(await messaging.checkChannel(hub, bot.profile, channel));
  if (channel !== mailSenders.EMAIL) return found;
  if (["off", "incomplete", "gateway_off", "not_yet", "failing"].includes(found.verdict))
    return found;
  if (canManage) {
    const learned = await mailSenders.learnMailServer(hub, bot.profile).catch(() => null);
    if (learned && !learned.hotServed) savedAt.set(bot, Date.now());
    if (learned) return learned.known ? found : { verdict: "senders_unknown" };
  }
  const drops = await mailSenders.dropsAllMail(hub, bot.profile);
  return drops ? { verdict: "senders_unknown" } : found;
}

async function savePlatform(
  hub: HermesHub,
  bot: BotConnection,
  action: Extract<MessagingAction, { op: "savePlatform" }>,
  lifetime?: AbortSignal,
): Promise<z.infer<typeof saveResult>> {
  const { platform, values, clear, enabled, owner, removeOwner, rules } = action;
  const keys = Object.keys(values);
  // Telegram and WhatsApp have their own setups, which name nobody and set no rule by themselves.
  const beyondSetup =
    (owner !== undefined || removeOwner !== undefined || rules !== undefined) &&
    enabled === undefined &&
    keys.length + clear.length === 0;
  if (NOT_LISTED.has(platform) && !(beyondSetup && isChannel(platform)))
    return { status: "notListed" };
  if (UNPROVEN_SENDERS.has(platform) && (enabled !== false || keys.length || clear.length))
    return { status: "notListed" };
  if (action.actor === "bot") {
    if (owner !== undefined || removeOwner !== undefined) return { status: "ownDevice" };
    if (Object.keys(rules ?? {}).some((rule) => !BOT_RULES.has(rule)))
      return { status: "ownDevice" };
    const refused = await botRefusal(hub, bot.profile, platform, keys, clear);
    if (refused) return refused;
  }
  const a2a = platform === "a2a" && enabled !== false;
  const judged = (key: string) =>
    isAddress(key, values[key]) || (enabled === undefined && !BOT_FIELD.test(key));
  const report =
    a2a || [...keys, ...clear].some(judged) ? await reportOf(hub, bot.profile, platform) : null;
  const fields = report?.fields ?? [];
  const known = A2A_TOKENS.some(
    (key) => values[key] || (!clear.includes(key) && fields.some((f) => f.key === key && f.set)),
  );
  if (a2a && !known && (enabled ?? report?.enabled))
    return {
      ok: false,
      field: A2A_TOKENS[0],
      message:
        "A2A needs a token before it is on: without one, any program on the Bot's computer can give it work.",
    };
  const outdated = outdatedSecrets(fields, values, clear);
  if (outdated[0])
    return {
      ok: false,
      field: outdated[0].key,
      message:
        `Saved for the address before this change: ${outdated.map(({ label }) => label).join(", ")}. ` +
        "Give each again with the new address, or remove it.",
    };
  if (!action.apart && letsIn(action, report)) return { status: "letsIn" };
  requireCurrent(hub, bot, lifetime);
  try {
    const ruled = rules ? await channelRules.writeRules(hub, bot.profile, platform, rules) : [];
    const written = await messaging.savePlatform(hub, bot.profile, platform, {
      enabled,
      env: values,
      clear,
      ...(owner === undefined ? {} : { owner }),
      ...(removeOwner === undefined ? {} : { removeOwner }),
    });
    const { owners } = written;
    const hotServed = (await learnAfterSave(hub, bot, action, lifetime)) && written.hotServed;
    // What takes something away holds at once, not from the next restart.
    const takes = enabled === false || removeOwner !== undefined;
    // The gateway reads its own rules only when it starts, whatever the platform picked up.
    const starts = ruled.some(({ rule }) => channelRules.isGatewayRule(rule));
    if (starts || (takes && !hotServed)) await restart(hub, bot, lifetime);
    return {
      ...saved(bot, hotServed || takes || starts),
      ...(owners.length > 0 ? { owners } : {}),
      ...(ruled.length > 0 ? { rules: ruled } : {}),
    };
  } catch (error) {
    if (error instanceof channelRules.NoSuchRule) return { status: "notListed" };
    if (!(error instanceof messaging.ChannelValueRefused)) throw error;
    requireCurrent(hub, bot, lifetime);
    const current = report ?? (await reportOf(hub, bot.profile, platform).catch(() => null));
    // A provider can quote a submitted credential in its refusal.
    const message = Object.values(values)
      .sort((a, b) => b.length - a.length)
      .reduce((text, value) => text.replaceAll(value, "[value]"), error.detail);
    return {
      ok: false,
      field: refusedField(error.detail, [...keys, ...clear], current?.fields ?? []),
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
        return { op, ...(await check(hub, bot, action)) };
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
          .withoutDismissed(
            lists.pending.filter(
              (row) => row.profile === profile && !UNPROVEN_SENDERS.has(row.platform),
            ),
          )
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
        if (UNPROVEN_SENDERS.has(action.platform)) return { op, ok: false };
        return { op, ok: await pairing.approve(hub, profile, action.platform, action.requestId) };
      case "dismiss":
        pairing.pairingWatch(hub).dismiss({
          profile,
          platform: action.platform,
          requestId: action.requestId,
        });
        return { op };
      case "revoke": {
        const { platform, userId } = action;
        const owners = await messaging.dropOwner(hub, profile, platform, userId);
        const ok = await pairing.revoke(hub, profile, platform, userId);
        if (owners.length === 0) return { op, ok };
        await restart(hub, bot, lifetime);
        return { op, ok, owners };
      }
      case "limitSenders":
        await messaging.limitAllSenders(hub, profile);
        return { op };
    }
  } catch (error) {
    if (op === "telegramLink" && error instanceof messaging.ChannelValueRefused) {
      return { op, result: { ok: false, reason: "refused" } };
    }
    if (error instanceof BindingError) throw error;
    throw new BindingError("unreachable");
  }
}
