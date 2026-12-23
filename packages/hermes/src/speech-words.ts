/** A word speech-to-text keeps getting wrong, and what it writes instead when the person knows it. */
export interface SpeechWord {
  word: string;
  heardAs: string | null;
}

/** How one person is heard. */
export interface Hearing {
  /** A two- or three-letter code; null has the provider detect it. */
  language: string | null;
  words: readonly SpeechWord[];
}

/** The words as the hint a speech-to-text model reads before it listens; null for none. */
export const speechPrompt = (words: readonly SpeechWord[]): string | null =>
  words.length ? `${words.map(({ word }) => word).join(", ")}.` : null;

const escaped = (text: string) => text.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");
/** One spelling for upper and lower case, the dotted and dotless Turkish i included. */
const folded = (text: string) => text.toLowerCase().replaceAll("i\u0307", "i").replaceAll("ı", "i");

/**
 * Puts the person's word where the provider wrote what it misheard, as whole words only. Not every
 * provider takes the hint, so this holds for all of them. One pass, so a replacement is never
 * replaced again.
 */
export function corrected(text: string, words: readonly SpeechWord[]): string {
  const wrong = new Map<string, string>();
  for (const { word, heardAs } of words) if (heardAs) wrong.set(folded(heardAs), word);
  if (!wrong.size) return text;
  const any = [...wrong.keys()]
    .sort((a, b) => b.length - a.length)
    .map((heard) => escaped(heard).replaceAll("i", "(?:i|ı|İ)").replace(/\s+/g, "\\s+"))
    .join("|");
  const found = new RegExp(`(?<![\\p{L}\\p{N}])(?:${any})(?![\\p{L}\\p{N}])`, "giu");
  return text.replace(found, (heard) => wrong.get(folded(heard).replace(/\s+/g, " ")) ?? heard);
}
