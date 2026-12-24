import type { WaitingCard } from "../roster.ts";

/**
 * The Bots that started waiting on the person since the last look, for a toast in the app. The
 * Bot whose chat is on screen shows its own request; Bots already waiting at the first look are
 * left to the roster's "Waiting for you" cards. Returns who waits now, for the next look.
 */
export function startedWaiting(
  before: ReadonlySet<string> | null,
  waiting: readonly WaitingCard[],
  viewing: string | null,
): { now: Set<string>; fresh: WaitingCard[] } {
  const now = new Set(waiting.map((card) => card.bot.id));
  if (before === null) return { now, fresh: [] };
  const fresh = waiting.filter((card) => !before.has(card.bot.id) && card.bot.id !== viewing);
  return { now, fresh };
}

/** The words of that toast, which take the Bot's `name`. */
export const needNoticeKey = ({ need: { kind } }: WaitingCard) =>
  `notifications.toast.${kind === "approval" || kind === "question" ? kind : "other"}` as const;

const BROWSERS: readonly [RegExp, string][] = [
  [/EdgA?\//, "Edge"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/OPR\//, "Opera"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/CriOS\/|Chrome\/|Chromium\//, "Chrome"],
  [/Safari\//, "Safari"],
];

const SYSTEMS: readonly [RegExp, string][] = [
  [/iPhone|iPod/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Macintosh|Mac OS X/, "Mac"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];

/**
 * A name for a device from its browser's user agent, such as "Chrome · Android", the same in
 * every language: browser and system names are product names. Null when neither is known.
 */
export function deviceLabel(userAgent: string): string | null {
  const browser = BROWSERS.find(([pattern]) => pattern.test(userAgent))?.[1];
  const system = SYSTEMS.find(([pattern]) => pattern.test(userAgent))?.[1];
  return [browser, system].filter(Boolean).join(" · ") || null;
}
