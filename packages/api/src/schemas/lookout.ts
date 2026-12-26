import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { topicIdSchema } from "./topics.ts";

// The lookout: after a Bot's longer work for a person, a side check of the chat (the Bot's own
// model on its own conversation, with no tools) may note one thing the person would be sorry to
// miss. The note shows to that person beside the chat until they answer it.

/** `know`: how something the work rests on works; `heads_up`: something in this work that costs them if missed. */
export const lookoutTagSchema = z.enum(["know", "heads_up"]);
export type LookoutTag = z.infer<typeof lookoutTagSchema>;

/**
 * A note the lookout shows: its line, and the title and explanation (Markdown) the check wrote with
 * it, which show once the person opens the note (`opened`).
 */
export const lookoutNoteSchema = z.object({
  id: z.string(),
  tag: lookoutTagSchema,
  learn: z.string(),
  title: z.string(),
  explanation: z.string(),
  opened: z.boolean(),
  at: z.number(),
});
export type LookoutNote = z.infer<typeof lookoutNoteSchema>;

/** How the explanation is rewritten: more plainly, or with the real parts named. */
export const lookoutDepthSchema = z.enum(["simpler", "detail"]);
export type LookoutDepth = z.infer<typeof lookoutDepthSchema>;

/**
 * A person's answer to a note: they got it (`understood`), knew it already (`known`), closed it
 * (`dismissed`) or found it beside their work (`not_relevant`).
 */
export const lookoutAnswerSchema = z.enum(["understood", "known", "dismissed", "not_relevant"]);
export type LookoutAnswer = z.infer<typeof lookoutAnswerSchema>;

export const lookoutNoteIdSchema = z.string().regex(/^[\w-]{1,64}$/);

/** The chat a note is about: a Bot's Bot Chat, or one of its topics. */
export const lookoutChatSchema = z.object({
  botId: botIdSchema,
  topic: topicIdSchema.nullish(),
});

/** The words a note's quote is written with, in the person's language. */
export interface NoteQuoteWords {
  /** The line before the quote, in the person's voice: they send it. */
  intro: string;
  /** The note's tag, as the person reads it. */
  tag: string;
}

/**
 * A note as it goes into the person's message box when they take it to the Bot: a line saying what
 * follows, then the note's line, title and explanation quoted, then room for their own words.
 */
export function noteQuote(note: LookoutNote, words: NoteQuoteWords): string {
  const quoted = [`**${words.tag}** · ${note.learn}`, "", `**${note.title}**`]
    .concat(note.explanation.split("\n"))
    .map((line) => (line.trim() ? `> ${line}` : ">"));
  return `${words.intro}\n\n${quoted.join("\n")}\n\n`;
}

/**
 * The note a message opens with, as the person left it in the box (an optional line before a quote,
 * and the quote), and their own words after it; null when the message opens with no quote.
 */
export function splitNoteQuote(text: string): { note: string; rest: string } | null {
  const lines = text.split("\n");
  let at = lines.findIndex((line) => line.trim() !== "");
  if (at < 0) return null;
  const start = at;
  if (!lines[at]?.startsWith(">")) {
    at = lines.findIndex((line, index) => index > start && line.trim() !== "");
    if (at < 0 || !lines[at]?.startsWith(">")) return null;
  }
  let last = at;
  for (let index = at; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (line.startsWith(">")) last = index;
    else if (line.trim()) break;
  }
  return {
    note: lines.slice(start, last + 1).join("\n"),
    rest: lines
      .slice(last + 1)
      .join("\n")
      .trim(),
  };
}
