import type { Bot } from "@novogent/api/schemas/bots";
import type { SetupState } from "@novogent/api/schemas/setup";

// The rules behind the welcome's words and the arrival of the Bots already here. Clients format
// the result in the person's language (Intl.ListFormat and the i18n catalog).

/** Names a sentence lists in full; past this many it names two and counts the rest. */
const NAMED_IN_FULL = 3;
const NAMED_BEFORE_MORE = 2;

/** Who a sentence names: "Ada", "Ada and Bora", "Ada, Bora and Cem", or "Ada, Bora and 4 more". */
export function namesLine(
  names: readonly string[],
  total = names.length,
): { names: string[]; more: number } {
  const count = Math.max(total, names.length);
  if (count <= NAMED_IN_FULL) return { names: names.slice(0, count), more: 0 };
  const shown = names.slice(0, NAMED_BEFORE_MORE);
  return { names: shown, more: count - shown.length };
}

/** Counts past this read "100+", so a long-used Hermes does not read like a ledger. */
const COUNT_CAP = 99;

/** A count as the welcome says it: the number, or capped as "100+". */
export function cappedCount(count: number): { count: number; capped: boolean } {
  return count > COUNT_CAP ? { count: COUNT_CAP + 1, capped: true } : { count, capped: false };
}

/**
 * The Bots of `order` (the welcome order the server gives) with what every screen shows of them;
 * a Bot the list does not have yet is left out.
 */
export function arrivals(order: SetupState["bots"], bots: readonly Bot[]): Bot[] {
  const byId = new Map(bots.map((bot) => [bot.id, bot]));
  return order.flatMap((entry) => {
    const bot = byId.get(entry.id);
    return bot ? [bot] : [];
  });
}

/** Faces the arrival shows; the rest are a "+N". */
export const ARRIVAL_FACES = 6;

/**
 * Where the arriving faces sit and the order they land in. `slots[i]` is the place in the row of
 * the i-th Bot (the main Bot is the 0th): the main Bot in the middle, the next ones nearest it on
 * alternating sides. `landing` lists Bot indexes in landing order: the outermost first, the main
 * Bot last.
 */
export function arrivalLayout(count: number): { slots: number[]; landing: number[] } {
  const n = Math.max(0, Math.min(count, ARRIVAL_FACES));
  if (n === 0) return { slots: [], landing: [] };
  const centre = Math.floor(n / 2);
  const slots = [centre];
  for (let step = 1; slots.length < n; step += 1) {
    if (centre - step >= 0) slots.push(centre - step);
    if (slots.length < n && centre + step < n) slots.push(centre + step);
  }
  const distance = (i: number) => Math.abs((slots[i] ?? centre) - centre);
  const others = slots
    .map((_, i) => i)
    .filter((i) => i !== 0)
    .sort((a, b) => distance(b) - distance(a) || (slots[a] ?? 0) - (slots[b] ?? 0));
  return { slots, landing: [...others, 0] };
}
