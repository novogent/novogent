import type {
  AccessRequest,
  AllowedPerson,
  Channel,
  ChannelSetups,
  MessagingOverview,
  Platform,
  TelegramSetup,
  WhatsAppLink,
} from "@novogent/api/schemas/messaging";

// A Bot's messaging channels and the people asking to reach it, in a person's words. The sentences
// live in `packages/i18n` (group `messaging`); these functions pick the sentence and its values.

/** A Telegram setup that is still going: worth watching closely. */
export const telegramActive = (setup: Pick<TelegramSetup, "phase"> | null | undefined) =>
  setup?.phase === "waiting" || setup?.phase === "saving";

/** A WhatsApp link still showing a code or saving the scan. */
export const whatsAppActive = (link: Pick<WhatsAppLink, "phase"> | null | undefined) =>
  link?.phase === "starting" ||
  link?.phase === "installing" ||
  link?.phase === "waiting" ||
  link?.phase === "saving";

/** A code past its time has expired, whatever the last answer said. */
export function effectiveTelegram(setup: TelegramSetup, now = Date.now()): TelegramSetup {
  return setup.phase === "waiting" && setup.expiresAt <= now
    ? { ...setup, phase: "expired" }
    : setup;
}

export function effectiveWhatsApp(link: WhatsAppLink, now = Date.now()): WhatsAppLink {
  return link.phase === "waiting" && link.expiresAt !== null && link.expiresAt <= now
    ? { ...link, phase: "expired" }
    : link;
}

/** Telegram, WhatsApp and every other platform, as their states read. */
const everyChannel = (overview: MessagingOverview): Pick<Channel | Platform, "state">[] => [
  overview.channels.telegram,
  overview.channels.whatsapp,
  ...overview.platforms,
];

export type MessagingTileKey =
  | "messaging.tile.on"
  | "messaging.tile.off"
  | "messaging.tile.waiting"
  | "messaging.tile.linking"
  | "messaging.tile.unfinished"
  | "messaging.tile.problem";

/**
 * What the Bot page's Messaging tile says: a setup under way first ("Waiting" for the Telegram
 * code, "Linking" for WhatsApp), then one that did not finish, then how the channels stand.
 */
export function messagingTileNote(
  overview: MessagingOverview,
  setups: ChannelSetups | undefined,
): { key: MessagingTileKey; live: boolean } {
  const telegram = setups?.telegram;
  const whatsapp = setups?.whatsapp;
  if (telegramActive(telegram)) return { key: "messaging.tile.waiting", live: false };
  if (whatsAppActive(whatsapp)) return { key: "messaging.tile.linking", live: false };
  const unfinished = (phase: string | undefined) => phase === "failed" || phase === "expired";
  if (unfinished(telegram?.phase) || unfinished(whatsapp?.phase)) {
    return { key: "messaging.tile.unfinished", live: false };
  }
  const channels = everyChannel(overview);
  if (channels.some((channel) => channel.state === "on")) {
    return { key: "messaging.tile.on", live: overview.gateway === "running" };
  }
  if (channels.some((channel) => channel.state === "problem")) {
    return { key: "messaging.tile.problem", live: false };
  }
  if (channels.some((channel) => channel.state === "starting")) {
    return { key: "messaging.tile.on", live: false };
  }
  return { key: "messaging.tile.off", live: false };
}

export type ChannelStatus =
  | {
      key:
        | "messaging.status.off"
        | "messaging.status.turnedOff"
        | "messaging.status.incomplete"
        | "messaging.status.starting"
        | "messaging.status.on";
    }
  | { key: "messaging.status.onAs"; values: { username: string } }
  | { key: "messaging.status.onWith"; values: { account: string } }
  | {
      key:
        | "messaging.status.gatewayOff"
        | "messaging.status.startupFailed"
        | "messaging.status.notAnswering"
        | "messaging.status.unlinked"
        | "messaging.status.shared";
    };

/** What a channel's status line reads: Telegram and WhatsApp carry their account, others none. */
type StatusOf = Pick<Platform, "state" | "problem" | "shared" | "configured"> &
  Partial<Pick<Channel, "username" | "account">>;

/**
 * One channel's or platform's status line, and its tone: a green light when on, amber while it
 * settles or misses a setting.
 */
export function channelStatus(channel: StatusOf | Channel): {
  status: ChannelStatus;
  tone: "on" | "settling" | "problem" | "off";
} {
  if (channel.shared) return { status: { key: "messaging.status.shared" }, tone: "off" };
  switch (channel.state) {
    case "off":
      // A platform keeps its settings while off; Telegram and WhatsApp drop theirs.
      return "configured" in channel && channel.configured
        ? { status: { key: "messaging.status.turnedOff" }, tone: "off" }
        : { status: { key: "messaging.status.off" }, tone: "off" };
    case "incomplete":
      return { status: { key: "messaging.status.incomplete" }, tone: "settling" };
    case "starting":
      return { status: { key: "messaging.status.starting" }, tone: "settling" };
    case "on": {
      if (channel.username) {
        return {
          status: { key: "messaging.status.onAs", values: { username: channel.username } },
          tone: "on",
        };
      }
      const account = accountLabel(channel.account);
      return account
        ? { status: { key: "messaging.status.onWith", values: { account } }, tone: "on" }
        : { status: { key: "messaging.status.on" }, tone: "on" };
    }
    case "problem":
      return {
        status: {
          key:
            channel.problem === "gateway_off"
              ? "messaging.status.gatewayOff"
              : channel.problem === "startup_failed"
                ? "messaging.status.startupFailed"
                : channel.problem === "unlinked"
                  ? "messaging.status.unlinked"
                  : "messaging.status.notAnswering",
        },
        tone: "problem",
      };
  }
}

/** "+1 555 123 4567" for North American numbers; "+44…" as it comes otherwise. */
export function phoneLabel(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (!digits) return null;
  const northAmerican = /^1(\d{3})(\d{3})(\d{4})$/.exec(digits);
  return northAmerican
    ? `+1 ${northAmerican[1]} ${northAmerican[2]} ${northAmerican[3]}`
    : `+${digits}`;
}

/** The linked WhatsApp account as a person reads it: its number, else its name. */
export function accountLabel(
  account: { name: string | null; phone: string | null } | null | undefined,
): string | null {
  return phoneLabel(account?.phone) ?? (account?.name?.trim() || null);
}

/** A t.me link to the Bot's own Telegram bot. */
export const telegramBotLink = (username: string) =>
  `https://t.me/${encodeURIComponent(username.replace(/^@/, ""))}`;

/** A wa.me link to a chat with `phone`; a person's own number opens "Message yourself". */
export const whatsAppChatLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}`;

/** "9:41": the time left on a code. */
export function countdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const PLATFORM_NAMES: Record<string, string> = { telegram: "Telegram", whatsapp: "WhatsApp" };

/** A messaging platform's own name; another platform's id reads capitalized, in words. */
export function platformName(platform: string): string {
  const words = platform.replace(/_/g, " ");
  return PLATFORM_NAMES[platform] ?? words.charAt(0).toUpperCase() + words.slice(1);
}

export type PersonName =
  | { name: string }
  | { key: "messaging.person.telegram"; values: { id: string } }
  | { key: "messaging.person.someone"; values: { platform: string } };

/**
 * Someone asking or allowed, by the name their platform gave. A WhatsApp id is not always a phone
 * number, so it is never shown; a Telegram user without a name shows by their number.
 */
export function personName(
  person: Pick<AccessRequest | AllowedPerson, "platform" | "userName" | "userId">,
): PersonName {
  const name = person.userName.trim();
  if (name) return { name };
  if (person.platform === "telegram" && /^\d+$/.test(person.userId)) {
    return { key: "messaging.person.telegram", values: { id: person.userId } };
  }
  return { key: "messaging.person.someone", values: { platform: platformName(person.platform) } };
}

export type RequestAge =
  | { key: "messaging.age.now" | "messaging.age.hour" }
  | { key: "messaging.age.minutes"; count: number };

/** How long ago someone asked; Hermes keeps a request for an hour. */
export function requestAge(at: number, now = Date.now()): RequestAge {
  const minutes = Math.round((now - at) / 60_000);
  if (minutes < 1) return { key: "messaging.age.now" };
  if (minutes < 60) return { key: "messaging.age.minutes", count: minutes };
  return { key: "messaging.age.hour" };
}

/** How often a Bot's messaging page reads the channels again: closely while one settles. */
export function overviewPollMs(overview: MessagingOverview | undefined): number | false {
  if (!overview) return false;
  return everyChannel(overview).some((channel) => channel.state === "starting") ? 3000 : false;
}
