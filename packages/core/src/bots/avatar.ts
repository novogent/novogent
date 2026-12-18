import type { BotAvatar } from "@novogent/api/schemas/bots";
import { defaultAvatar, sameLook } from "@novogent/avatar";

/** The look a draft shows for the Bot `botId`: its own, or the one the id picks while it has none. */
export function draftAvatar(avatar: BotAvatar | null, botId: string): BotAvatar {
  return avatar ?? defaultAvatar(botId);
}

/** True when both looks draw the same avatar in the same colour. */
export function sameAvatar(a: BotAvatar | null, b: BotAvatar | null): boolean {
  return sameLook(a, b);
}
