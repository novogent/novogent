import type { AvatarExpression } from "@novogent/avatar";

import { fromCodepointToUnicode, fromHexcodeToCodepoint } from "emojibase";

/** How many reactions sit one tap away under a reply, before the full emoji list. */
export const QUICK_REACTION_COUNT = 6;

/**
 * The quick reactions before a device has used any, as Emojibase hexcodes: thumbs up, red heart,
 * tears of joy, party popper, thinking face, thumbs down. Each is fully qualified (red heart keeps
 * its FE0F) so it equals the emoji the picker gives and the one Hermes stores.
 */
const DEFAULT_REACTIONS = ["1F44D", "2764-FE0F", "1F602", "1F389", "1F914", "1F44E"].map((hex) =>
  fromCodepointToUnicode(fromHexcodeToCodepoint(hex)),
);

/** How a Bot's face takes the reactions people give most, by their first code point. */
const FELT: Readonly<Record<string, AvatarExpression>> = {
  "1F44D": "affirm",
  "1F44C": "affirm",
  "2705": "affirm",
  "2764": "love",
  "1F60D": "love",
  "1F970": "love",
  "1F602": "bounce",
  "1F923": "bounce",
  "1F604": "bounce",
  "1F389": "success",
  "1F44F": "smug",
  "1F525": "smug-bounce",
  "1F680": "fly-up",
  "1F914": "ponder",
  "1F440": "observe",
  "1F62E": "surprise",
  "1F64F": "bow",
  "1F44E": "failure",
  "1F622": "puppy-eyes",
  "1F62D": "puppy-eyes",
  "1F620": "wary",
  "1F621": "wary",
};

/** What a Bot's face plays when a person gives its message `emoji`; a wink for any other. */
export const reactionExpression = (emoji: string): AvatarExpression =>
  FELT[emoji.codePointAt(0)?.toString(16).toUpperCase() ?? ""] ?? "wink";

/** The quick reactions: the ones this device used last, newest first, then the defaults. */
export function quickReactions(recent: readonly string[]): string[] {
  return [...new Set([...recent, ...DEFAULT_REACTIONS])].slice(0, QUICK_REACTION_COUNT);
}

/** The part of a key-value store the recent reactions need: the web's localStorage fits it. */
export interface ReactionStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const RECENT_KEY = "novogent:reaction-recent";
// The `bots.react` input's limit; the longest emoji sequence today is 15 UTF-16 units.
const MAX_LENGTH = 16;
const EMOJI = /\p{Emoji}/u;

const isReaction = (value: unknown): value is string =>
  typeof value === "string" && value.length <= MAX_LENGTH && EMOJI.test(value);

/**
 * The reactions this device used, newest first, kept on this device only. Storage that refuses
 * (private mode, quota) or holds something else reads as none and drops the write.
 */
export function reactionRecents(storage: ReactionStorage | null) {
  const read = (): string[] => {
    try {
      const parsed: unknown = JSON.parse(storage?.getItem(RECENT_KEY) ?? "[]");
      return Array.isArray(parsed) ? parsed.filter(isReaction).slice(0, QUICK_REACTION_COUNT) : [];
    } catch {
      return [];
    }
  };
  return {
    read,
    /** Puts `emoji` first and returns the new list. */
    remember(emoji: string): string[] {
      const next = [emoji, ...read().filter((each) => each !== emoji)].slice(
        0,
        QUICK_REACTION_COUNT,
      );
      try {
        storage?.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // Unwritable storage: the quick row keeps its defaults next time.
      }
      return next;
    },
  };
}

/** One emoji on a message with who gave it: `"user"` is the person, `"agent"` the Bot. */
export interface ReactionGroup {
  emoji: string;
  authors: string[];
  mine: boolean;
}

/**
 * The reactions on a message grouped by emoji in the order they first appear, so the person and the
 * Bot giving the same one show as one mark with a count of two.
 */
export function groupReactions(
  reactions: readonly { emoji: string; author: string }[] | undefined,
): ReactionGroup[] {
  const groups = new Map<string, ReactionGroup>();
  for (const { emoji, author } of reactions ?? []) {
    const group = groups.get(emoji) ?? { emoji, authors: [], mine: false };
    group.authors.push(author);
    if (author === "user") group.mine = true;
    groups.set(emoji, group);
  }
  return [...groups.values()];
}
