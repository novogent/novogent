import type { Channel, ChannelId, Platform } from "@novogent/api/schemas/messaging";

import { errorCode } from "../voice/problems.ts";
import { telegramBotLink, whatsAppChatLink } from "./words.ts";

export const CHANNEL_NAMES: Record<ChannelId, string> = {
  telegram: "Telegram",
  whatsapp: "WhatsApp",
};

/** Show only known channel failures. A provider error may contain a credential. */
export function channelIssue(error: unknown, account = false) {
  switch (errorCode(error)) {
    case "CONFLICT":
      return account ? "messaging.accountConflict" : "messaging.changed";
    case "NOT_KEPT_APART":
      return "messaging.notKeptApart";
    case "SERVICE_UNAVAILABLE":
    case "BAD_GATEWAY":
    case "GATEWAY_TIMEOUT":
    case "NOT_IMPLEMENTED":
    case "GONE":
      return "messaging.unavailable";
    default:
      return null;
  }
}

/**
 * The steps that link an app by its code. A phone cannot scan its own screen, so on a phone Telegram
 * opens from a button instead. The last step names the Bot the person goes back to.
 */
export function linkSteps(app: ChannelId, phone: boolean) {
  if (app === "whatsapp")
    return [
      "messaging.whatsapp.stepSettings",
      "messaging.whatsapp.stepLinked",
      "messaging.whatsapp.stepScan",
    ] as const;
  return phone
    ? ([
        "messaging.telegram.stepOpen",
        "messaging.telegram.stepStartPhone",
        "messaging.telegram.stepBackPhone",
      ] as const)
    : ([
        "messaging.telegram.stepScan",
        "messaging.telegram.stepStart",
        "messaging.telegram.stepBack",
      ] as const);
}

/** Where a set-up channel opens in its own app, once its account is known. */
export function channelChat(id: ChannelId, channel: Pick<Channel, "username" | "account">) {
  if (id === "telegram")
    return channel.username
      ? ({
          href: telegramBotLink(channel.username),
          label: "messaging.telegram.openBot",
        } as const)
      : null;
  return channel.account?.phone
    ? ({
        href: whatsAppChatLink(channel.account.phone),
        label: "messaging.whatsapp.openChat",
      } as const)
    : null;
}

/** The other platforms: the ones in use first, then Hermes's order. */
export function orderPlatforms(platforms: readonly Platform[]): Platform[] {
  const inUse = (platform: Platform) => platform.state !== "off" || platform.configured;
  return [...platforms.filter(inUse), ...platforms.filter((one) => !inUse(one))];
}
