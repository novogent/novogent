import type { Bot } from "@novogent/api/schemas/bots";
import { topicView } from "@novogent/api/schemas/topic-id";

import { waitingCards, waitingTopics, type AskNeed, type RosterRow } from "../roster.ts";

/** A Bot that waits on the person in its Bot Chat, or in one of their topics. */
export interface PersonNeed {
  /** The conversation it waits in, as `conversationOnScreen` names it. */
  conversation: string;
  bot: Bot;
  topic: string | null;
  /** What it needs; a topic does not say before it is opened. */
  kind: AskNeed["kind"] | null;
}

export const needsOf = (rows: RosterRow[]): PersonNeed[] => [
  ...waitingCards(rows).map(({ bot, need }) => ({
    conversation: bot.id,
    bot,
    topic: null,
    kind: need.kind,
  })),
  ...rows.flatMap(({ bot, now }) =>
    waitingTopics(now.work).map(({ topic }) => ({
      conversation: topicView(bot.id, topic),
      bot,
      topic,
      kind: null,
    })),
  ),
];

/**
 * The needs that came up since the last look, for a toast in the app. The conversation on screen
 * shows its own request; needs already there at the first look are left to the roster. Returns the
 * conversations that wait now, for the next look.
 */
export function startedWaiting(
  before: ReadonlySet<string> | null,
  waiting: readonly PersonNeed[],
  viewing: string | null,
): { now: Set<string>; fresh: PersonNeed[] } {
  const now = new Set(waiting.map((need) => need.conversation));
  if (before === null) return { now, fresh: [] };
  const fresh = waiting.filter(
    ({ conversation }) => !before.has(conversation) && conversation !== viewing,
  );
  return { now, fresh };
}

/** The words of that toast, which take the Bot's `name`. */
export const needNoticeKey = ({ kind }: PersonNeed) =>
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
