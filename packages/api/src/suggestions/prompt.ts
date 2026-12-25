import { languageOf } from "../lookout/prompts";

// The side question that asks a chat's own agent for the person's likely next message, and how its
// answer is read. Text sent to Bots stays English; the suggestion is in the person's language.

/** The first line of the question; the development model answers by it. */
export const SUGGEST_HEADER = "[Novogent next message]";

const MAX_CHARS = 120;
const MAX_WORDS = 14;

export function suggestPrompt(to: { name: string; language: string | null }): string {
  const name = to.name.replace(/\s+/g, " ").trim() || "the person";
  return `${SUGGEST_HEADER}
This side question comes from Novogent, not from ${name}. Novogent offers ${name} one likely next message in the empty message box, which they may use or ignore.

Write the message ${name} would most likely send you next, given your last reply: one line of 2 to 12 words, in their voice, in ${languageOf(to.language)}. It is a request or an answer that moves this work on, never thanks, praise or a question you would ask them. Name the thing it is about, so that it stands on its own.

If the work is finished, or nothing next is clear, or you asked for something only ${name} knows, answer NONE. Never put a secret, a key or a password in it. Answer with the line alone, without quotes.`;
}

/** The suggested message; null when the answer holds none that fits one line of the box. */
export function readSuggestion(answer: string): string | null {
  const lines = answer.trim().split(/\r?\n/);
  const line = lines[0]?.trim().replace(/^["'\u201c\u201d`]+|["'\u201c\u201d`]+$/g, "") ?? "";
  // More lines are an explanation, and a line of its own mark would run as a command or a reference.
  if (lines.length > 1 || /^[/@[]/.test(line) || /^none\b/i.test(line)) return null;
  const words = line.split(/\s+/).filter(Boolean).length;
  return words > 1 && words <= MAX_WORDS && line.length <= MAX_CHARS ? line : null;
}
