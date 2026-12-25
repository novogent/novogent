import type { ChatInfo } from "@novogent/api/schemas/chat";

import { fullness } from "./info.ts";

/** The least a cold cache must add to the next reply before the chat says so, in US dollars. */
const WORTH_SAYING = 0.25;
/** A chat less full than this has nothing worth summarizing or leaving behind. */
const FULL_ENOUGH = 20;

/**
 * What the next reply costs to begin, in US dollars, when the chat is long and nothing of it is kept
 * by the model's service any more; null while it is cheap, or when no price is known or a plan pays.
 */
export function costlyReply(info: ChatInfo, now: number): number | null {
  const { contextUsed, cacheWarmUntil, readPrice } = info;
  if (info.costIncluded || !readPrice || !contextUsed) return null;
  if (cacheWarmUntil === undefined || cacheWarmUntil > now) return null;
  if ((fullness(info) ?? 0) < FULL_ENOUGH) return null;
  const millions = contextUsed / 1_000_000;
  if (millions * (readPrice.input - readPrice.cached) < WORTH_SAYING) return null;
  return millions * readPrice.input;
}
