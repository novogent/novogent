import { randomUUID } from "node:crypto";

import { z } from "zod";

import { HermesApiError } from "./api";
import type { HermesHub } from "./hub";
import { assertProfileName } from "./profile-name";
import { configureProfile, readProfileRow } from "./profiles";

// A Bot's messaging channels (Telegram, WhatsApp) over the HTTP API host. Hermes keeps each
// profile's channel settings in that profile's `.env` and `config.yaml`, and the messaging
// gateway (one process serving every profile) runs the adapters.
//
// Both setups are seen through by this server, not by a screen: Hermes holds a Telegram setup (and
// the bot token it is for) only in the API host's memory and hands the token over once, and a
// WhatsApp link needs its scan applied before the code runs out. A phone that finishes while the
// screen sleeps still ends in a saved channel. The API host is this server's child, so a setup
// does not outlive the server and needs no store of its own.

/** Hermes's messaging routes can take 15 s or more to answer; past this they are not going to. */
const SLOW_MS = 45_000;
const SETUP_POLL_MS = 2500;
const LINK_POLL_MS = 1500;
const MAX_BACKOFF_MS = 30_000;
/** The setup service turning a code down this many times in a row means it will not finish it. */
const SERVICE_TRIES = 4;
/** Hermes gives up on a WhatsApp setup after ten minutes, so an earlier one has let go by then. */
const LINK_WAIT_MS = 10 * 60_000;
/** A WhatsApp code nobody looked at for this long is let go: nobody can scan it. */
const LINK_LEASE_MS = 45_000;
/** How long a scanned link may take to be saved before it counts as not saved. */
const SAVE_WAIT_MS = 60_000;
/** Finished setups are forgotten after this, when nobody put them away. */
const KEEP_MS = 24 * 60 * 60_000;
/** Novogent's own record on the profile: the bot's @username and the linked WhatsApp account. */
const META_KEY = "novogent-messaging";

/** The messaging apps a person can set up from Novogent without a developer account. */
export const CHANNELS = ["telegram", "whatsapp"] as const;
export type ChannelId = (typeof CHANNELS)[number];

/** Settings Novogent clears when a channel is turned off (each must be on Hermes's card for it). */
const CHANNEL_ENV: Record<ChannelId, readonly string[]> = {
  telegram: ["TELEGRAM_BOT_TOKEN", "TELEGRAM_ALLOWED_USERS"],
  whatsapp: ["WHATSAPP_ENABLED", "WHATSAPP_MODE", "WHATSAPP_ALLOWED_USERS", "WHATSAPP_DM_POLICY"],
};

const detailOf = (error: HermesApiError): string => {
  const detail = error.detail;
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object" && "detail" in detail) {
    const inner = (detail as { detail: unknown }).detail;
    if (typeof inner === "string") return inner;
  }
  return "";
};

const refusedWith = (error: unknown, ...statuses: number[]): error is HermesApiError =>
  error instanceof HermesApiError && statuses.includes(error.status);

/** Hermes's platform ids go into a path: lowercase letters, digits and underscores. */
const PLATFORM_ID = /^[a-z][a-z0-9_]{0,31}$/;

// ---------------------------------------------------------------------------------------------
// Status

const fieldSchema = z.object({
  key: z.string(),
  required: z.boolean().nullish(),
  is_set: z.boolean().nullish(),
  /** Hermes sends a value only for a list of people or channels, never for a credential. */
  value: z.string().nullish(),
  prompt: z.string().nullish(),
  description: z.string().nullish(),
  help: z.string().nullish(),
  url: z.string().nullish(),
  is_password: z.boolean().nullish(),
  is_list: z.boolean().nullish(),
  advanced: z.boolean().nullish(),
});

const platformSchema = z.object({
  id: z.string(),
  name: z.string().nullish(),
  description: z.string().nullish(),
  docs_url: z.string().nullish(),
  enabled: z.boolean(),
  configured: z.boolean(),
  gateway_running: z.boolean(),
  state: z.string().nullish(),
  error_code: z.string().nullish(),
  error_message: z.string().nullish(),
  home_channel: z
    .object({ name: z.string().nullish(), chat_id: z.union([z.string(), z.number()]).nullish() })
    .nullish(),
  env_vars: z.array(fieldSchema).nullish(),
  relay_fronted: z.boolean().nullish(),
  whatsapp_setup: z.object({ mode: z.string().nullish() }).nullish(),
});
const platformsSchema = z.object({ platforms: z.array(platformSchema) });

/** A setting a platform takes, as Hermes declares it; its words are Hermes's (English). */
export interface PlatformField {
  /** Hermes's name for it in the profile's `.env`, such as `DISCORD_BOT_TOKEN`. */
  key: string;
  label: string;
  description: string;
  help: string;
  /** Where to get the value, when Hermes says. */
  url: string | null;
  required: boolean;
  set: boolean;
  /** A credential: its value never leaves Hermes. */
  secret: boolean;
  /** A comma-separated list of people or channels let in. */
  list: boolean;
  advanced: boolean;
  /** The value of a list; null for every other field. */
  value: string | null;
}

/** One messaging platform as Hermes reports it for a profile. */
export interface PlatformReport {
  id: string;
  name: string;
  description: string;
  guide: string | null;
  enabled: boolean;
  configured: boolean;
  gatewayRunning: boolean;
  state: string | null;
  errorCode: string | null;
  /** Hermes's own words on what went wrong (English). */
  errorMessage: string | null;
  homeChannel: string | null;
  shared: boolean;
  fields: PlatformField[];
  whatsappMode: WhatsAppMode | null;
}

const toField = (field: z.infer<typeof fieldSchema>): PlatformField => {
  const secret = field.is_password === true;
  const list = !secret && field.is_list === true;
  return {
    key: field.key,
    label: field.prompt?.trim() || field.key,
    description: field.description?.trim() ?? "",
    help: field.help?.trim() ?? "",
    url: field.url?.trim() || null,
    required: field.required === true,
    set: field.is_set === true,
    secret,
    list,
    advanced: field.advanced === true,
    value: list ? (field.value ?? "") : null,
  };
};

/** Every messaging platform Hermes offers the profile, with its state and the settings it takes. */
export async function readPlatforms(hub: HermesHub, profile: string): Promise<PlatformReport[]> {
  const { platforms } = await hub.api.request("GET", "/api/messaging/platforms", {
    profile,
    schema: platformsSchema,
    timeoutMs: SLOW_MS,
  });
  return platforms.map((row) => {
    const home = row.home_channel;
    return {
      id: row.id,
      name: row.name?.trim() || row.id,
      description: row.description?.trim() ?? "",
      guide: row.docs_url?.trim() || null,
      enabled: row.enabled,
      configured: row.configured,
      gatewayRunning: row.gateway_running,
      state: row.state ?? null,
      errorCode: row.error_code ?? null,
      errorMessage: row.error_message?.trim() || null,
      homeChannel: home
        ? home.name?.trim() || (home.chat_id == null ? null : String(home.chat_id))
        : null,
      shared: row.relay_fronted === true,
      fields: (row.env_vars ?? []).map(toField),
      whatsappMode: row.id === "whatsapp" ? whatsappModeOf(row.whatsapp_setup?.mode) : null,
    };
  });
}

/** One channel as Hermes reports it for a profile; credentials never leave this module. */
export interface ChannelReport {
  id: ChannelId;
  enabled: boolean;
  configured: boolean;
  gatewayRunning: boolean;
  /** Hermes's word: `connected`, `connecting`, `retrying`, `fatal`, `pending_restart`, `disabled`, … */
  state: string | null;
  errorCode: string | null;
  /** Reached through Hermes's shared Team Gateway bot rather than a bot of the profile's own. */
  shared: boolean;
  /** WhatsApp only: `bot` (a number of its own) or `self-chat` (the person's own WhatsApp). */
  whatsappMode: WhatsAppMode | null;
}

export type WhatsAppMode = "bot" | "self-chat";
const whatsappModeOf = (raw: string | null | undefined): WhatsAppMode | null =>
  raw === "bot" || raw === "self-chat" ? raw : null;

/** The profile's Telegram and WhatsApp out of every platform Hermes reports. */
export function channelsOf(
  platforms: readonly PlatformReport[],
): Record<ChannelId, ChannelReport | null> {
  const pick = (id: ChannelId): ChannelReport | null => {
    const row = platforms.find((platform) => platform.id === id);
    if (!row) return null;
    return {
      id,
      enabled: row.enabled,
      configured: row.configured,
      gatewayRunning: row.gatewayRunning,
      state: row.state,
      errorCode: row.errorCode,
      shared: row.shared,
      whatsappMode: row.whatsappMode,
    };
  };
  return { telegram: pick("telegram"), whatsapp: pick("whatsapp") };
}

const runtimeSchema = z.object({ state: z.string().nullish(), error_code: z.string().nullish() });
const gatewayStatusSchema = z.object({
  gateway_running: z.boolean(),
  gateway_platforms: z.record(z.string(), runtimeSchema.nullable()).nullish(),
});

/** Whether the messaging gateway serves this profile, and its adapters' own states. */
export interface GatewayReport {
  running: boolean;
  platforms: Record<string, { state: string | null; errorCode: string | null }>;
}

export async function readGateway(hub: HermesHub, profile: string): Promise<GatewayReport> {
  const status = await hub.api.request("GET", "/api/status", {
    profile,
    schema: gatewayStatusSchema,
    timeoutMs: SLOW_MS,
  });
  const platforms: GatewayReport["platforms"] = {};
  for (const [id, runtime] of Object.entries(status.gateway_platforms ?? {})) {
    if (runtime)
      platforms[id] = { state: runtime.state ?? null, errorCode: runtime.error_code ?? null };
  }
  return { running: status.gateway_running, platforms };
}

const testSchema = z.object({
  ok: z.boolean(),
  state: z.string().nullish(),
  auth_posture: z.enum(["open", "allowlist", "pairing", "deny_all"]).nullish(),
});

/** What Hermes's own check of a channel found, without its English message. */
export interface ChannelCheck {
  ok: boolean;
  state: string | null;
  /** Who can get through, when the channel is connected. */
  posture: "open" | "allowlist" | "pairing" | "deny_all" | null;
}

export async function checkChannel(
  hub: HermesHub,
  profile: string,
  channel: string,
): Promise<ChannelCheck> {
  if (!PLATFORM_ID.test(channel)) throw new Error(`Not a messaging platform id: ${channel}`);
  const result = await hub.api.request("POST", `/api/messaging/platforms/${channel}/test`, {
    profile,
    schema: testSchema,
    timeoutMs: SLOW_MS,
  });
  return { ok: result.ok, state: result.state ?? null, posture: result.auth_posture ?? null };
}

/**
 * Hermes refused a platform's change (a bot token in the wrong shape, a setting the platform does
 * not take, a port another Bot's listener serves); nothing was saved. `detail` is Hermes's reason.
 */
export class ChannelValueRefused extends Error {
  override name = "ChannelValueRefused";
  constructor(
    readonly detail: string,
    options?: ErrorOptions,
  ) {
    super("Hermes refused the value", options);
  }
}

/**
 * The Hermes commands someone let in by a messaging app may run, by Hermes's own names: the ones
 * that act on the conversation they are in. Hermes adds `/help` and `/whoami`. Approving a step is
 * not among them, so a step that waits for approval there waits for an admin.
 */
export const SENDER_COMMANDS: readonly string[] = [
  // What Telegram sends when a person opens the chat; Hermes answers nothing to it.
  "start",
  "new",
  "goal",
  "goal-add",
  "btw",
  "bg",
  "stop",
  "queue",
  "steer",
  "retry",
  "undo",
  "compress",
  "loop",
  "plan",
  "review",
  "status",
  "context",
  "agents",
];

const idList = z
  .union([z.string(), z.number(), z.array(z.union([z.string(), z.number()]))])
  .nullish()
  .transform((listed) =>
    (Array.isArray(listed) ? listed.map(String) : String(listed ?? "").split(","))
      .map((id) => id.trim())
      .filter(Boolean),
  );
const accessSchema = z.object({
  allow_admin_from: idList,
  group_allow_admin_from: idList,
  user_allowed_commands: idList,
  group_user_allowed_commands: idList,
});
const accessBlock = z.looseObject({ extra: z.record(z.string(), z.unknown()).nullish() });
const accessConfig = z.looseObject({
  platforms: z.record(z.string(), z.unknown()).nullish().catch(null),
});

/**
 * Stands on an admin list where no person is known. Hermes lets everybody run every command while
 * that list is empty. A sender can choose its id on some platforms, so this one is not guessable.
 */
const NO_ADMIN = "nobody-";

/** The lists the profile holds for a platform now. */
function listsOf(config: z.infer<typeof accessConfig>, platform: string) {
  // Hermes reads a platform's block at the top level too, under what `platforms` says.
  const blocks = [config[platform], config.platforms?.[platform]].flatMap((block) => {
    const read = accessBlock.safeParse(block);
    return read.success ? [read.data, read.data.extra ?? {}] : [];
  });
  return accessSchema.parse(Object.assign({}, ...blocks));
}

/** Everybody known who may run every command, in direct messages or in groups. */
const ownersIn = (
  lists: Pick<z.infer<typeof accessSchema>, "allow_admin_from" | "group_allow_admin_from">,
) =>
  [...new Set([...lists.allow_admin_from, ...lists.group_allow_admin_from])].filter(
    (id) => !id.startsWith(NO_ADMIN),
  );

/** Somebody, by the platform's own id, who now may run every command there, or no longer may. */
export interface OwnerChange {
  id: string;
  named: boolean;
}

/** Who may run every command on each of `platforms`, in direct messages or in groups. */
export async function readOwners(
  hub: HermesHub,
  profile: string,
  platforms: readonly string[],
): Promise<Record<string, string[]>> {
  const config = await hub.api.request("GET", "/api/config", { profile, schema: accessConfig });
  return Object.fromEntries(
    platforms.flatMap((platform) => {
      const known = ownersIn(listsOf(config, platform));
      return known.length > 0 ? [[platform, known]] : [];
    }),
  );
}

/**
 * Takes the right to run every command from somebody a platform lets in no more; answers what
 * changed, which is nothing when they did not have it.
 */
export async function dropOwner(
  hub: HermesHub,
  profile: string,
  platform: string,
  userId: string,
): Promise<OwnerChange[]> {
  // WhatsApp lists a person by their number and lets them in by an address that starts with it.
  const id = platform === "whatsapp" ? userId.replace(/[:@].*$/, "") : userId;
  const owners = (await readOwners(hub, profile, [platform]))[platform] ?? [];
  return owners.includes(id) ? limitSenders(hub, profile, platform, undefined, id) : [];
}

/**
 * Limits the Hermes commands of the people a platform lets in to `SENDER_COMMANDS`, in direct
 * messages and in groups; `owner` is the platform's own id of somebody who may run them all, and
 * `removed` of somebody who no longer may. Lists already on the profile stay. Hermes reads them from
 * the config file alone, so this goes before the platform is turned on. Answers which of the two
 * the lists did not already say.
 */
export async function limitSenders(
  hub: HermesHub,
  profile: string,
  platform: string,
  owner?: string,
  removed?: string,
): Promise<OwnerChange[]> {
  if (!PLATFORM_ID.test(platform)) throw new Error(`Not a messaging platform id: ${platform}`);
  // Hermes checks the commands of Novogent's own chats under this name.
  if (platform === "local") return [];
  const config = await hub.api.request("GET", "/api/config", { profile, schema: accessConfig });
  const kept = listsOf(config, platform);
  const admins = (listed: string[]) => {
    const known = listed.filter((id) => !id.startsWith(NO_ADMIN) && id !== removed);
    if (owner && !known.includes(owner)) known.push(owner);
    if (known.length > 0) return known;
    const nobody = listed.filter((id) => id.startsWith(NO_ADMIN));
    return nobody.length > 0 ? nobody : [`${NO_ADMIN}${randomUUID()}`];
  };
  const commands = (listed: string[]) => (listed.length > 0 ? listed : [...SENDER_COMMANDS]);
  const limits = {
    allow_admin_from: admins(kept.allow_admin_from),
    group_allow_admin_from: admins(kept.group_allow_admin_from),
    user_allowed_commands: commands(kept.user_allowed_commands),
    group_user_allowed_commands: commands(kept.group_user_allowed_commands),
  };
  if (JSON.stringify(limits) === JSON.stringify(kept)) return [];
  await hub.api.request("PUT", "/api/config", {
    profile,
    body: { config: { platforms: { [platform]: { extra: limits } } } },
    schema: z.object({ ok: z.literal(true) }),
  });
  const [before, after] = [ownersIn(kept), ownersIn(limits)];
  return [...new Set([owner, removed])].flatMap((id) =>
    id !== undefined && before.includes(id) !== after.includes(id)
      ? [{ id, named: after.includes(id) }]
      : [],
  );
}

/**
 * `limitSenders` for every platform that is on for the profile already. An administrator's locked
 * configuration stays as it is: only they can write it.
 */
export async function limitAllSenders(hub: HermesHub, profile: string): Promise<void> {
  try {
    for (const { id, enabled } of await readPlatforms(hub, profile))
      if (enabled) await limitSenders(hub, profile, id);
  } catch (error) {
    if (!refusedWith(error, 409) || !error.managed) throw error;
  }
}

const updatedSchema = z.object({ ok: z.literal(true), hot_served: z.boolean().nullish() });

/** The bare write behind `savePlatform`; true when the running gateway picked it up by itself. */
export async function writePlatform(
  hub: HermesHub,
  profile: string,
  platform: string,
  change: { enabled?: boolean; env?: Record<string, string>; clear?: readonly string[] },
): Promise<boolean> {
  const result = await hub.api.request("PUT", `/api/messaging/platforms/${platform}`, {
    profile,
    body: {
      ...(change.enabled === undefined ? {} : { enabled: change.enabled }),
      env: change.env ?? {},
      clear_env: change.clear ?? [],
      profile,
    },
    schema: updatedSchema,
    timeoutMs: SLOW_MS,
  });
  return result.hot_served === true;
}

/**
 * Writes a platform's switch and settings into the profile; `enabled` left out keeps it as it is.
 * Values go to Hermes only; Hermes logs the names of the keys it wrote, never their values.
 * `hotServed` is true when the running gateway picked the change up by itself, so no restart is
 * needed. The people it lets in are limited first (`limitSenders`); `owner` is the platform's own id
 * of somebody who runs every command there and answers the steps that wait for approval, and
 * `removeOwner` of somebody who no longer does. `owners` is what that changed.
 */
export async function savePlatform(
  hub: HermesHub,
  profile: string,
  platform: string,
  change: {
    enabled?: boolean;
    env?: Record<string, string>;
    clear?: readonly string[];
    owner?: string;
    removeOwner?: string;
  },
): Promise<{ hotServed: boolean; owners: OwnerChange[] }> {
  if (!PLATFORM_ID.test(platform)) throw new Error(`Not a messaging platform id: ${platform}`);
  try {
    const owners =
      change.enabled === false
        ? []
        : await limitSenders(hub, profile, platform, change.owner, change.removeOwner);
    return { hotServed: await writePlatform(hub, profile, platform, change), owners };
  } catch (error) {
    // A managed Hermes refuses every write the same way, whatever the values: not theirs to fix.
    if (refusedWith(error, 400, 409) && !error.managed)
      throw new ChannelValueRefused(detailOf(error), { cause: error });
    throw error;
  }
}

/**
 * Links a Telegram bot the person already has, by the token BotFather gave them. With no list of
 * allowed people, Hermes asks everyone new for the owner's OK (its pairing).
 */
export function linkTelegramBot(
  hub: HermesHub,
  profile: string,
  token: string,
): Promise<{ hotServed: boolean }> {
  return savePlatform(hub, profile, "telegram", {
    enabled: true,
    env: { TELEGRAM_BOT_TOKEN: token },
    clear: ["TELEGRAM_ALLOWED_USERS"],
  });
}

/**
 * Turns a channel off and removes its settings. A WhatsApp device stays under Linked devices on
 * the phone: Hermes cannot unlink it.
 */
export async function turnOffChannel(
  hub: HermesHub,
  profile: string,
  channel: ChannelId,
): Promise<{ hotServed: boolean }> {
  const result = await savePlatform(hub, profile, channel, {
    enabled: false,
    clear: CHANNEL_ENV[channel],
  });
  await remember(hub, profile, { [channel]: null });
  return result;
}

// ---------------------------------------------------------------------------------------------
// The messaging gateway

const actionSchema = z.object({ ok: z.boolean().nullish() });
const START_WAIT_MS = 20_000;

/**
 * Asks Hermes to start the profile's messaging gateway and waits until it reports running. False
 * when it never came up. Hermes answers 409 when the shared gateway already serves the profile.
 * The people its platforms let in are limited first (`limitAllSenders`).
 */
export async function startGateway(hub: HermesHub, profile: string): Promise<boolean> {
  assertProfileName(profile);
  await limitAllSenders(hub, profile);
  try {
    await hub.api.request("POST", "/api/gateway/start", { profile, schema: actionSchema });
  } catch (error) {
    if (!refusedWith(error, 409)) throw error;
  }
  const until = Date.now() + START_WAIT_MS;
  while (Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const running = await readGateway(hub, profile).then(
      (report) => report.running,
      () => false,
    );
    if (running) return true;
  }
  return false;
}

/**
 * Restarts the messaging gateway now; Hermes interrupts work in progress to do it. The people its
 * platforms let in are limited first (`limitAllSenders`), those of a platform on for long included.
 * A platform turned off stops answering only here, so a limit Hermes does not save holds nothing up.
 */
export async function restartGateway(hub: HermesHub, profile: string): Promise<void> {
  await limitAllSenders(hub, profile).catch(() => undefined);
  await hub.api.request("POST", "/api/gateway/restart", {
    profile,
    schema: z.object({ ok: z.literal(true) }),
  });
  hub.restarting();
}

const restartSchema = z.object({
  ok: z.literal(true),
  restart_started: z.boolean().nullish(),
  needs_restart: z.boolean().nullish(),
});
/** Hermes restarts messaging after a setup only when no Bot is in the middle of something. */
function restartOutcome(
  hub: HermesHub,
  result: z.infer<typeof restartSchema>,
): "started" | "needed" {
  if (result.restart_started !== true) return "needed";
  hub.restarting();
  return "started";
}

// ---------------------------------------------------------------------------------------------
// What Hermes does not keep: the bot's @username and the linked WhatsApp account

const metaSchema = z.object({
  telegram: z.object({ username: z.string() }).nullish(),
  whatsapp: z.object({ name: z.string().nullish(), phone: z.string().nullish() }).nullish(),
});

export interface ChannelMemory {
  telegramUsername: string | null;
  whatsappAccount: { name: string | null; phone: string | null } | null;
}

/** What Novogent noted on the profile when a channel was set up; empty when Hermes has none. */
export async function readChannelMemory(hub: HermesHub, profile: string): Promise<ChannelMemory> {
  const row = await readProfileRow(hub, profile).catch(() => null);
  const meta = metaSchema.safeParse(row?.ui_meta?.[META_KEY]);
  const found = meta.success ? meta.data : {};
  return {
    telegramUsername: found.telegram?.username ?? null,
    whatsappAccount: found.whatsapp
      ? { name: found.whatsapp.name ?? null, phone: found.whatsapp.phone ?? null }
      : null,
  };
}

/** Notes a change on the profile; a Hermes that does not keep it loses only the names on screen. */
async function remember(
  hub: HermesHub,
  profile: string,
  change: Partial<Record<ChannelId, Record<string, unknown> | null>>,
): Promise<void> {
  await configureProfile(hub, profile, {
    uiMeta: (row) => {
      const current = row?.ui_meta?.[META_KEY];
      const base =
        current && typeof current === "object" ? (current as Record<string, unknown>) : {};
      return { [META_KEY]: { ...base, ...change } };
    },
  }).catch(() => undefined);
}

// ---------------------------------------------------------------------------------------------
// Telegram: Hermes's setup service makes the Bot its own Telegram bot

export type TelegramPhase = "waiting" | "saving" | "done" | "expired" | "failed";
export type TelegramFailure =
  /** Hermes restarted (or forgot the setup) before Telegram finished. */
  | "restarted"
  /** The code was used somewhere else. */
  | "claimed"
  /** Telegram did not say who the person is. */
  | "no_owner"
  /** The setup service would not finish this code. */
  | "refused"
  /** Hermes could not save the bot. */
  | "not_saved";

/** One Bot's Telegram setup as every screen sees it. */
export interface TelegramSetup {
  phase: TelegramPhase;
  /** The t.me link the person opens; the QR code holds `qr`. */
  link: string;
  qr: string;
  /** Milliseconds since the epoch. */
  expiresAt: number;
  username: string | null;
  failure: TelegramFailure | null;
  /** After saving: whether Hermes restarted messaging itself or a restart is still needed. */
  restart: "started" | "needed" | null;
  updatedAt: number;
}

/** Why a Telegram setup could not start: Hermes is unreachable, or its setup service is. */
export class TelegramStartError extends Error {
  override name = "TelegramStartError";
  constructor(readonly reason: "unreachable" | "service" | "unknown") {
    super(`Telegram setup did not start (${reason})`);
  }
}

const telegramStartSchema = z.object({
  pairing_id: z.string().min(1),
  deep_link: z.string().min(1),
  qr_payload: z.string().nullish(),
  expires_at: z.string().nullish(),
});
const telegramStatusSchema = z.object({
  status: z.string(),
  bot_username: z.string().nullish(),
  owner_user_id: z.string().nullish(),
});
const telegramAppliedSchema = restartSchema.extend({ bot_username: z.string().nullish() });

const telegramPath = (id: string) => `/api/messaging/telegram/onboarding/${encodeURIComponent(id)}`;

interface TelegramRecord extends TelegramSetup {
  id: string;
  /** Whether Telegram was on when the code was made; a forgotten code is then never taken as done. */
  wasOn?: boolean;
}

/** The setups in flight on one Hermes, one per Bot; a new code replaces the Bot's earlier one. */
export class TelegramSetups {
  private readonly records = new Map<string, TelegramRecord>();
  private readonly starts = new Map<string, symbol>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly failures = new Map<string, number>();
  private readonly refusals = new Map<string, number>();
  private readonly busy = new Set<string>();
  private closed = false;

  constructor(
    private readonly hub: HermesHub,
    private readonly options: { pollMs?: number } = {},
  ) {}

  /** The Bot's setup; a code past its time reads as expired whatever the last look said. */
  get(profile: string): TelegramSetup | null {
    this.prune();
    const record = this.records.get(profile);
    if (!record) return null;
    const { id: _id, wasOn: _wasOn, ...setup } = record;
    return setup.phase === "waiting" && Date.now() >= setup.expiresAt
      ? { ...setup, phase: "expired" }
      : setup;
  }

  /** Gets a fresh code for the Bot; the bot will be called `name`. */
  async start(profile: string, name: string): Promise<TelegramSetup> {
    assertProfileName(profile);
    if (this.closed) throw new TelegramStartError("unreachable");
    const start = Symbol(profile);
    this.starts.set(profile, start);
    let body: z.infer<typeof telegramStartSchema>;
    try {
      body = await this.hub.api.request("POST", "/api/messaging/telegram/onboarding/start", {
        body: { bot_name: name },
        schema: telegramStartSchema,
        timeoutMs: SLOW_MS,
      });
    } catch (error) {
      if (this.starts.get(profile) === start) this.starts.delete(profile);
      if (error instanceof HermesApiError) {
        throw new TelegramStartError(
          error.status === 502 || error.status === 503 ? "service" : "unknown",
        );
      }
      throw new TelegramStartError(error instanceof z.ZodError ? "service" : "unreachable");
    }
    const previous = this.records.get(profile);
    if (this.starts.get(profile) !== start) {
      if (!this.closed) void this.release(body.pairing_id);
      throw new TelegramStartError("unreachable");
    }
    this.starts.delete(profile);
    if (previous?.phase === "waiting") void this.release(previous.id);
    const expiresAt = Date.parse(body.expires_at ?? "");
    const record: TelegramRecord = {
      id: body.pairing_id,
      phase: "waiting",
      link: body.deep_link,
      qr: body.qr_payload || body.deep_link,
      expiresAt: Number.isFinite(expiresAt) ? expiresAt : Date.now() + 10 * 60_000,
      username: null,
      failure: null,
      restart: null,
      updatedAt: Date.now(),
    };
    this.records.set(profile, record);
    this.failures.delete(profile);
    this.refusals.delete(profile);
    this.schedule(profile, this.pollMs);
    void this.landed(profile).then(
      (on) => this.update(profile, record.id, { wasOn: on }),
      () => undefined,
    );
    return this.get(profile) ?? record;
  }

  /** Stops waiting (Hermes lets the code go), or puts a finished setup away. */
  cancel(profile: string): void {
    const record = this.records.get(profile);
    this.starts.delete(profile);
    if (!record) return;
    this.records.delete(profile);
    clearTimeout(this.timers.get(profile));
    this.timers.delete(profile);
    this.failures.delete(profile);
    this.refusals.delete(profile);
    if (record.phase === "waiting") void this.release(record.id);
  }

  close(): void {
    this.closed = true;
    this.starts.clear();
    this.records.clear();
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }

  private get pollMs(): number {
    return this.options.pollMs ?? SETUP_POLL_MS;
  }

  private prune(): void {
    for (const [profile, record] of this.records) {
      if (terminalTelegram(record.phase) && Date.now() - record.updatedAt > KEEP_MS) {
        this.records.delete(profile);
      }
    }
  }

  private update(profile: string, id: string, change: Partial<TelegramRecord>): boolean {
    const record = this.records.get(profile);
    // Cancelled, or replaced by a newer code, while Hermes was answering.
    if (!record || record.id !== id) return false;
    this.records.set(profile, { ...record, ...change, updatedAt: Date.now() });
    return true;
  }

  private settle(profile: string, id: string, phase: TelegramPhase, failure?: TelegramFailure) {
    this.update(profile, id, { phase, failure: failure ?? null });
    return null;
  }

  private schedule(profile: string, delay: number): void {
    clearTimeout(this.timers.get(profile));
    if (this.closed) return;
    const timer = setTimeout(() => void this.tick(profile), delay);
    timer.unref?.();
    this.timers.set(profile, timer);
  }

  private async tick(profile: string): Promise<void> {
    this.timers.delete(profile);
    const record = this.records.get(profile);
    if (!record || terminalTelegram(record.phase) || this.busy.has(record.id)) return;
    this.busy.add(record.id);
    let next: number | null;
    try {
      next = await this.step(profile, record);
    } catch {
      next = this.backoff(profile);
    } finally {
      this.busy.delete(record.id);
    }
    const now = this.records.get(profile);
    if (next === null) {
      this.failures.delete(profile);
      this.refusals.delete(profile);
    } else if (now?.id === record.id && !terminalTelegram(now.phase)) {
      this.schedule(profile, next);
    }
  }

  private backoff(profile: string): number {
    const tries = (this.failures.get(profile) ?? 0) + 1;
    this.failures.set(profile, tries);
    return Math.min(this.pollMs * 2 ** tries, MAX_BACKOFF_MS);
  }

  private steady(profile: string): number {
    this.failures.delete(profile);
    return this.pollMs;
  }

  /** One look at Hermes; the delay before the next one, or null once the setup is settled. */
  private async step(profile: string, record: TelegramRecord): Promise<number | null> {
    const late = Date.now() >= record.expiresAt;
    let body: z.infer<typeof telegramStatusSchema>;
    try {
      body = await this.hub.api.request("GET", telegramPath(record.id), {
        schema: telegramStatusSchema,
        timeoutMs: SLOW_MS,
      });
    } catch (error) {
      if (!(error instanceof HermesApiError))
        return late ? this.finishLate(profile, record) : this.backoff(profile);
      if (error.status === 404) {
        // Hermes no longer has it: it restarted, the code ran out, or someone else saved it.
        if ((record.phase === "saving" || record.wasOn === false) && (await this.landed(profile))) {
          return this.done(profile, record, record.username, null);
        }
        return late
          ? this.settle(profile, record.id, "expired")
          : this.settle(profile, record.id, "failed", "restarted");
      }
      if (error.status === 410) {
        const expired = late || /expired/i.test(detailOf(error));
        return expired
          ? this.settle(profile, record.id, "expired")
          : this.settle(profile, record.id, "failed", "claimed");
      }
      if (late) return this.finishLate(profile, record);
      // "Unavailable" is the setup service not answering, which passes; anything else is the
      // service turning this code down, and asking again does not change that.
      if (error.status === 502 && !/unavailable/i.test(detailOf(error))) {
        const refused = (this.refusals.get(profile) ?? 0) + 1;
        this.refusals.set(profile, refused);
        if (refused >= SERVICE_TRIES) return this.settle(profile, record.id, "failed", "refused");
      }
      return this.backoff(profile);
    }
    this.refusals.delete(profile);
    if (body.status === "waiting") {
      return late ? this.settle(profile, record.id, "expired") : this.steady(profile);
    }
    if (body.status !== "ready") return this.backoff(profile);
    const owner = body.owner_user_id;
    if (!owner) return this.settle(profile, record.id, "failed", "no_owner");
    const username = body.bot_username || record.username;
    if (!this.update(profile, record.id, { phase: "saving", username })) return null;
    return this.apply(profile, { ...record, phase: "saving", username }, owner);
  }

  /** Saves the bot for the Bot, letting in only the person who made it; Hermes forgets the code. */
  private async apply(
    profile: string,
    record: TelegramRecord,
    owner: string,
  ): Promise<number | null> {
    let result: z.infer<typeof telegramAppliedSchema>;
    try {
      await limitSenders(this.hub, profile, "telegram", owner);
      result = await this.hub.api.request("POST", `${telegramPath(record.id)}/apply`, {
        profile,
        body: { allowed_user_ids: [owner], profile },
        schema: telegramAppliedSchema,
        timeoutMs: SLOW_MS,
      });
    } catch (error) {
      if (!(error instanceof HermesApiError)) return this.backoff(profile);
      if (error.status === 404) {
        if (await this.landed(profile)) return this.done(profile, record, record.username, null);
        return this.settle(profile, record.id, "failed", "restarted");
      }
      // Not ready after all: look again. A managed Hermes's refusal is final, so it is not saved.
      if (error.status === 409 && !error.managed) return this.steady(profile);
      if (error.status >= 400 && error.status < 500) {
        return this.settle(profile, record.id, "failed", "not_saved");
      }
      return this.backoff(profile);
    }
    return this.done(
      profile,
      record,
      result.bot_username || record.username,
      restartOutcome(this.hub, result),
    );
  }

  private async done(
    profile: string,
    record: TelegramRecord,
    username: string | null,
    restart: "started" | "needed" | null,
  ): Promise<null> {
    if (!this.update(profile, record.id, { phase: "done", username, failure: null, restart })) {
      return null;
    }
    if (username) await remember(this.hub, profile, { telegram: { username, since: Date.now() } });
    return null;
  }

  /** Past the code's time without an answer: Hermes has let it go, so this is the last look. */
  private async finishLate(profile: string, record: TelegramRecord): Promise<null> {
    if (record.phase === "saving") {
      if (await this.landed(profile)) return this.done(profile, record, record.username, null);
      return this.settle(profile, record.id, "failed", "not_saved");
    }
    return this.settle(profile, record.id, "expired");
  }

  /** Whether Telegram is saved and on for the Bot. */
  private async landed(profile: string): Promise<boolean> {
    const platforms = await readPlatforms(this.hub, profile).catch(() => []);
    const telegram = platforms.find((platform) => platform.id === "telegram");
    return Boolean(telegram?.enabled && telegram.configured);
  }

  private async release(id: string): Promise<void> {
    await this.hub.api
      .request("DELETE", telegramPath(id), { schema: z.unknown() })
      .catch(() => undefined);
  }
}

const terminalTelegram = (phase: TelegramPhase) =>
  phase === "done" || phase === "expired" || phase === "failed";

// ---------------------------------------------------------------------------------------------
// WhatsApp: Hermes links an account the way WhatsApp Web does, through its bundled bridge

export type WhatsAppPhase =
  /** Asking Hermes to begin, or waiting for an earlier setup to let go. */
  | "starting"
  /** Hermes is getting its WhatsApp bridge ready (the first time it downloads it). */
  | "installing"
  /** The code is on screen; waiting for the phone to scan it. */
  | "waiting"
  /** Scanned; Hermes saves the link and turns WhatsApp on. */
  | "saving"
  | "done"
  | "expired"
  | "failed";

export type WhatsAppFailure =
  /** Hermes could not get the bridge ready (no internet, no Node.js). */
  | "install"
  /** WhatsApp turned the link down. */
  | "logged_out"
  /** Another setup started meanwhile. */
  | "elsewhere"
  /** The account asks for passkey verification, which this setup cannot do. */
  | "passkey"
  /** WhatsApp is on for the Bot, so a fresh link would take the session from under it. */
  | "busy"
  | "not_saved"
  | "unreachable"
  | "unknown";

export interface WhatsAppLink {
  phase: WhatsAppPhase;
  mode: WhatsAppMode;
  qr: string | null;
  expiresAt: number | null;
  account: { name: string | null; phone: string | null } | null;
  failure: WhatsAppFailure | null;
  restart: "started" | "needed" | null;
  updatedAt: number;
}

const whatsappSchema = z.object({
  pairing_id: z.string().min(1),
  status: z.string(),
  qr_payload: z.string().nullish(),
  expires_at: z.string().nullish(),
  account_name: z.string().nullish(),
  account_phone: z.string().nullish(),
  error: z.string().nullish(),
});

const whatsappPath = (id: string) => `/api/messaging/whatsapp/onboarding/${encodeURIComponent(id)}`;

/** Hermes's reason for a failed link, in Novogent's terms. */
export function whatsappFailure(error: string | null | undefined): WhatsAppFailure {
  const text = error ?? "";
  if (/passkey/i.test(text)) return "passkey";
  if (/npm|install|node\.js|dependenc/i.test(text)) return "install";
  if (/logged_out|logged out/i.test(text)) return "logged_out";
  if (/superseded/i.test(text)) return "elsewhere";
  return "unknown";
}

interface LinkRecord extends WhatsAppLink {
  id: string | null;
  claim: string | null;
  /** When an earlier setup first held this one up. */
  waitingSince: number | null;
  seenAt: number;
  attempt: symbol;
}

const activeLink = (phase: WhatsAppPhase) =>
  phase === "starting" || phase === "installing" || phase === "waiting";

/** WhatsApp links in flight on one Hermes, one per Bot. */
export class WhatsAppLinks {
  private readonly records = new Map<string, LinkRecord>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly blips = new Map<string, number>();
  private closed = false;

  constructor(
    private readonly hub: HermesHub,
    private readonly options: { pollMs?: number; leaseMs?: number } = {},
  ) {}

  /** The Bot's link; `watching` says a screen shows its code, which keeps the code alive. */
  get(profile: string, watching = false): WhatsAppLink | null {
    const record = this.records.get(profile);
    if (!record) return null;
    if (watching) record.seenAt = Date.now();
    if (terminalLink(record.phase) && Date.now() - record.updatedAt > KEEP_MS) {
      this.records.delete(profile);
      return null;
    }
    return view(record);
  }

  /** Shows a code for linking the Bot and sees it through. `fresh` puts an earlier link aside. */
  start(profile: string, mode: WhatsAppMode, fresh = false): WhatsAppLink {
    assertProfileName(profile);
    if (this.closed) throw new Error("The Hermes installation is closed");
    const previous = this.records.get(profile);
    if (previous?.id && (activeLink(previous.phase) || previous.claim))
      void this.release(previous.id);
    const record: LinkRecord = {
      id: null,
      claim: null,
      phase: "starting",
      mode,
      qr: null,
      expiresAt: null,
      account: null,
      failure: null,
      restart: null,
      updatedAt: Date.now(),
      waitingSince: null,
      seenAt: Date.now(),
      attempt: Symbol(profile),
    };
    this.records.set(profile, record);
    this.blips.delete(profile);
    void this.begin(profile, record.attempt, fresh);
    return view(record);
  }

  /** Stops showing a code (Hermes stops its bridge), or puts a finished link away. */
  cancel(profile: string): void {
    const record = this.records.get(profile);
    clearTimeout(this.timers.get(profile));
    this.timers.delete(profile);
    this.blips.delete(profile);
    this.records.delete(profile);
    if (record?.id && (activeLink(record.phase) || record.claim)) void this.release(record.id);
  }

  /** A one-use handle for this scan. The Hermes pairing ID never crosses machines. */
  pendingClaim(profile: string): string | null {
    return this.records.get(profile)?.claim ?? null;
  }

  async decide(profile: string, claim: string, allowed: boolean): Promise<WhatsAppLink | null> {
    const record = this.records.get(profile);
    if (!record?.id || record.claim !== claim || record.phase !== "saving") return null;
    record.claim = null;
    clearTimeout(this.timers.get(profile));
    this.timers.delete(profile);
    if (allowed) {
      await this.apply(profile, record.attempt);
    } else {
      this.set(profile, record.attempt, { phase: "failed", failure: "elsewhere" });
      await this.release(record.id);
    }
    const current = this.current(profile, record.attempt);
    return current ? view(current) : null;
  }

  close(): void {
    this.closed = true;
    this.records.clear();
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }

  private get pollMs(): number {
    return this.options.pollMs ?? LINK_POLL_MS;
  }

  private current(profile: string, attempt: symbol): LinkRecord | null {
    const record = this.records.get(profile);
    return record && record.attempt === attempt ? record : null;
  }

  private set(profile: string, attempt: symbol, change: Partial<LinkRecord>): LinkRecord | null {
    const record = this.current(profile, attempt);
    if (!record) return null;
    const next = { ...record, ...change, updatedAt: Date.now() };
    this.records.set(profile, next);
    return next;
  }

  private schedule(profile: string, delay: number, run: () => Promise<void>): void {
    clearTimeout(this.timers.get(profile));
    if (this.closed) return;
    const timer = setTimeout(() => void run(), delay);
    timer.unref?.();
    this.timers.set(profile, timer);
  }

  private async begin(profile: string, attempt: symbol, fresh: boolean): Promise<void> {
    const record = this.current(profile, attempt);
    if (!record) return;
    let body: z.infer<typeof whatsappSchema>;
    try {
      body = await this.hub.api.request("POST", "/api/messaging/whatsapp/onboarding/start", {
        profile,
        body: { mode: record.mode, profile, reset_session: fresh },
        schema: whatsappSchema,
        timeoutMs: 30_000,
      });
    } catch (error) {
      const now = this.current(profile, attempt);
      if (!now) return;
      if (refusedWith(error, 409)) {
        const detail = detailOf(error);
        const since = now.waitingSince ?? Date.now();
        // One setup runs at a time; an earlier one holds on until it is done.
        if (/still active/i.test(detail) && Date.now() - since < LINK_WAIT_MS) {
          if (Date.now() - now.seenAt > (this.options.leaseMs ?? LINK_LEASE_MS)) {
            this.cancel(profile);
            return;
          }
          this.set(profile, attempt, { waitingSince: since });
          this.schedule(profile, this.pollMs, () => this.begin(profile, attempt, fresh));
          return;
        }
        if (/in use/i.test(detail)) {
          this.set(profile, attempt, { phase: "failed", failure: "busy" });
          return;
        }
      }
      this.set(profile, attempt, {
        phase: "failed",
        failure: error instanceof HermesApiError ? whatsappFailure(detailOf(error)) : "unreachable",
      });
      return;
    }
    // Cancelled (or started over) while Hermes was answering: let its bridge go.
    if (!this.current(profile, attempt)) {
      if (!this.closed) void this.release(body.pairing_id);
      return;
    }
    this.advance(profile, attempt, body);
  }

  private advance(profile: string, attempt: symbol, body: z.infer<typeof whatsappSchema>): void {
    const before = this.current(profile, attempt);
    if (!before) return;
    const expiresAt = Date.parse(body.expires_at ?? "");
    const base: Partial<LinkRecord> = {
      id: body.pairing_id,
      waitingSince: null,
      expiresAt: Number.isFinite(expiresAt) ? expiresAt : before.expiresAt,
    };
    this.blips.delete(profile);
    const next = this.set(profile, attempt, { ...base, ...linkChange(body, before) });
    if (next?.phase === "saving") {
      if (!next.account?.phone) {
        void this.apply(profile, attempt);
        return;
      }
      // The scan is the first point at which Hermes knows the linked number. Wait for the
      // company server to reserve it before switching on the receiving adapter.
      const claim = randomUUID();
      next.claim = claim;
      this.schedule(profile, SAVE_WAIT_MS, async () => {
        const held = this.current(profile, attempt);
        if (held?.claim !== claim || !held.id) return;
        this.set(profile, attempt, { claim: null, phase: "failed", failure: "unreachable" });
        await this.release(held.id);
      });
    } else if (next && activeLink(next.phase)) {
      this.schedule(profile, this.pollMs, () => this.tick(profile, attempt));
    }
  }

  private async tick(profile: string, attempt: symbol): Promise<void> {
    this.timers.delete(profile);
    const record = this.current(profile, attempt);
    if (!record?.id || !activeLink(record.phase)) return;
    if (Date.now() - record.seenAt > (this.options.leaseMs ?? LINK_LEASE_MS)) {
      this.cancel(profile);
      return;
    }
    let body: z.infer<typeof whatsappSchema>;
    try {
      body = await this.hub.api.request("GET", whatsappPath(record.id), {
        schema: whatsappSchema,
        timeoutMs: 15_000,
      });
    } catch (error) {
      if (!this.current(profile, attempt)) return;
      // Hermes forgot it (it restarted): start again. A phone that already scanned comes straight
      // back as linked.
      if (refusedWith(error, 404)) return this.begin(profile, attempt, false);
      if (refusedWith(error, 410)) {
        this.set(profile, attempt, { phase: "expired" });
        return;
      }
      const blips = (this.blips.get(profile) ?? 0) + 1;
      this.blips.set(profile, blips);
      this.schedule(profile, Math.min(this.pollMs * 2 ** blips, 15_000), () =>
        this.tick(profile, attempt),
      );
      return;
    }
    this.advance(profile, attempt, body);
  }

  /** Saves the link for the Bot and turns WhatsApp on. */
  private async apply(profile: string, attempt: symbol): Promise<void> {
    const record = this.current(profile, attempt);
    if (!record?.id) return;
    let result: z.infer<typeof restartSchema>;
    try {
      // In their own WhatsApp the linked account is the person who set it up.
      const owner = record.mode === "self-chat" ? record.account?.phone : null;
      await limitSenders(this.hub, profile, "whatsapp", owner ?? undefined);
      result = await this.hub.api.request("POST", `${whatsappPath(record.id)}/apply`, {
        profile,
        body: { profile },
        schema: restartSchema,
        timeoutMs: SLOW_MS,
      });
    } catch (error) {
      if (!this.current(profile, attempt)) return;
      if (refusedWith(error, 404)) return this.begin(profile, attempt, false);
      if (refusedWith(error, 409) && !error.managed) {
        // Still flushing the linked device: look again in a moment, for a minute at most.
        if (Date.now() - record.updatedAt < SAVE_WAIT_MS) {
          this.schedule(profile, this.pollMs, () => this.apply(profile, attempt));
          return;
        }
      }
      this.set(profile, attempt, {
        phase: "failed",
        failure: refusedWith(error, 400, 409, 422) ? "not_saved" : "unreachable",
      });
      return;
    }
    const done = this.set(profile, attempt, {
      phase: "done",
      restart: restartOutcome(this.hub, result),
    });
    if (done) {
      await remember(this.hub, profile, {
        whatsapp: {
          name: done.account?.name ?? null,
          phone: done.account?.phone ?? null,
          mode: done.mode,
          since: Date.now(),
        },
      });
    }
  }

  private async release(id: string): Promise<void> {
    await this.hub.api
      .request("DELETE", whatsappPath(id), { schema: z.unknown(), timeoutMs: 10_000 })
      .catch(() => undefined);
  }
}

const terminalLink = (phase: WhatsAppPhase) =>
  phase === "done" || phase === "expired" || phase === "failed";

/** The next step of a link from what Hermes just said about it. */
export function linkChange(
  body: {
    status: string;
    qr_payload?: string | null;
    account_name?: string | null;
    account_phone?: string | null;
    error?: string | null;
  },
  before: Pick<WhatsAppLink, "phase" | "qr">,
): Partial<WhatsAppLink> {
  switch (body.status) {
    case "installing":
    case "starting":
      // Once it downloads, it stays "getting ready" until there is a code to show.
      return {
        phase:
          body.status === "installing" || before.phase === "installing" ? "installing" : "starting",
      };
    case "waiting":
      return { phase: "waiting", qr: body.qr_payload || before.qr };
    case "connected":
      return {
        phase: "saving",
        qr: null,
        account: { name: body.account_name ?? null, phone: body.account_phone ?? null },
      };
    case "expired":
      return { phase: "expired" };
    case "cancelled":
      return { phase: "failed", failure: "elsewhere" };
    case "error":
      return { phase: "failed", failure: whatsappFailure(body.error) };
    default:
      return {};
  }
}

function view(record: LinkRecord): WhatsAppLink {
  const {
    id: _id,
    claim: _claim,
    waitingSince: _since,
    seenAt: _seen,
    attempt: _attempt,
    ...link
  } = record;
  return link.phase === "waiting" && link.expiresAt !== null && Date.now() >= link.expiresAt
    ? { ...link, phase: "expired" }
    : link;
}
