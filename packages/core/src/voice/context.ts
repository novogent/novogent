import type { SpeechLanguage } from "@novogent/api/schemas/appearance";

import type { TimelineEntry } from "../chat/timeline.ts";
import { languageName } from "./speech-language.ts";
import { speakable } from "./spoken.ts";

/** Hermes keeps this much of a spoken turn's context and drops the rest. */
export const VOICE_CONTEXT_CHARS = 6000;
/** The conversation a voice turn carries: about the last twenty turns. */
export const VOICE_CONTEXT_TURNS = 20;
/** One long answer must not push out everything before it. */
const MESSAGE_CHARS = 600;

/**
 * Model input only, never shown or saved: how the Bot ends a call. The Bot decides when the call
 * is over, in any language, so nothing matches phrases.
 */
const HANGUP_NOTE =
  "(When the person ends the call, by saying goodbye or that this is all for now, answer with a " +
  "short goodbye in their language and put ::hangup alone on the last line: the call ends once " +
  "the goodbye is said. Use it only then, never to end a call they want to go on with.)";

/**
 * Model input only: the language the call hears the person in, and how the Bot moves it when the
 * person asks for another or starts speaking one, so their next words are heard in it.
 */
function languageNote(language: SpeechLanguage): string {
  const hears =
    language === "auto"
      ? "The call detects the language the person speaks."
      : `The call hears the person in ${languageName(language, "en")} (${language}).`;
  return (
    `(${hears} If they ask you to speak another language, or go on in one, answer in it and put ` +
    "::language{code} alone on the first line, with its two-letter ISO 639-1 code (::language{de}): " +
    "the call then hears them in that language.)"
  );
}

export interface SpokenLine {
  who: "person" | "bot";
  text: string;
}

/** What was said in the chat, as plain lines, oldest first: the person's words and the Bot's prose. */
export function spokenLines(entries: TimelineEntry[]): SpokenLine[] {
  const lines: SpokenLine[] = [];
  for (const entry of entries) {
    if (entry.kind === "user" && entry.text.trim()) {
      lines.push({ who: "person", text: entry.text.trim() });
    } else if (entry.kind === "turn" && !entry.live) {
      const prose = entry.groups
        .flatMap((group) => (group.kind === "text" ? [group.text] : []))
        .join("\n");
      const text = speakable(prose, "(link)").replace(/\s+/g, " ").trim();
      if (text) lines.push({ who: "bot", text });
    }
  }
  return lines;
}

const clip = (text: string, most: number) =>
  text.length <= most ? text : `${text.slice(0, Math.max(0, most - 1)).trimEnd()}…`;

/**
 * The end of the conversation within `turns` turns and `chars` characters, newest kept first and
 * returned oldest first, so a short spoken answer ("yes, Thursday") makes sense to the Bot.
 */
export function recentLines(
  lines: SpokenLine[],
  { turns = VOICE_CONTEXT_TURNS, chars }: { turns?: number; chars: number },
): SpokenLine[] {
  const kept: SpokenLine[] = [];
  let left = chars;
  for (let i = lines.length - 1; i >= 0 && kept.length < turns * 2; i--) {
    const line = lines[i];
    if (!line) continue;
    // Each line also carries its speaker ("Assistant: ") and a line break.
    const room = Math.min(MESSAGE_CHARS, left - 12);
    if (room < 16) break;
    const text = clip(line.text, room);
    kept.push({ who: line.who, text });
    left -= text.length + 12;
  }
  return kept.reverse();
}

/**
 * The context of a turn a live voice handed over: how to end the call, then what was said on it,
 * the voice's own words included (it answers small talk without the Bot), and the request as the
 * voice restated it. The live voice hears every language itself, so no language note goes.
 */
export function liveVoiceContext(exchange: SpokenLine[], request?: string): string {
  const restated = request?.trim()
    ? [`(The voice restated the request as: ${request.replace(/\s+/g, " ").trim()})`]
    : [];
  const budget = VOICE_CONTEXT_CHARS - [HANGUP_NOTE, ...restated].join("\n").length - 1;
  const lines = recentLines(exchange, { chars: budget }).map(
    (line) => `${line.who === "person" ? "User" : "Assistant"}: ${line.text}`,
  );
  return [HANGUP_NOTE, ...lines, ...restated].join("\n");
}

/** What the Bot said on a call that no message holds. */
export interface CallNotes {
  /** Its first words, when it called the person. */
  opening?: string | null | undefined;
  /** Its question whether the person is still there, which their words now follow. */
  asked?: string | null | undefined;
}

/**
 * The context a spoken turn carries to the Bot: how to end the call, the language it hears the
 * person in, what the Bot said that no message holds, then what was said lately.
 */
export function voiceContext(
  entries: TimelineEntry[],
  language: SpeechLanguage,
  { opening, asked }: CallNotes = {},
): string {
  const notes = [HANGUP_NOTE, languageNote(language)];
  if (opening) notes.push(`(You called the person, and opened the call with: ${opening})`);
  if (asked) notes.push(`(Nobody had spoken for a while, so you just asked the person: ${asked})`);
  const budget = VOICE_CONTEXT_CHARS - notes.join("\n").length - 1;
  const lines = recentLines(spokenLines(entries), { chars: budget }).map(
    (line) => `${line.who === "person" ? "User" : "Assistant"}: ${line.text}`,
  );
  return [...notes, ...lines].join("\n");
}
