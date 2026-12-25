import { randomUUID } from "node:crypto";

import { personWords } from "./words";

/** A person who writes in a chat: `person:<user id>` and their name. */
export interface Author {
  id: string;
  name: string;
}

/** Who wrote a stored or queued message: the name its label gives, and the id when Hermes kept it. */
export interface WrittenBy {
  name: string;
  id?: string;
}

/** Hermes caps each turn-author field at this many characters. */
const NAME_MAX = 200;
const PERSON_ID = /^person:[^/\s]{1,200}$/;
const LABEL = /^\[([^[\]|\r\n]{1,200})\](?: |$)/;

/** The label of a person whose name leaves nothing to show, or reads as a mark of the server's. */
const NAMELESS = "Member";
const SHOWN = /[^\s\p{DI}\p{M}]/u;
const MARK_NAME =
  /^(?:Novogent (?:decision|answer|secret|scan|settings|carry|wait|plan|note)\b|User message$|User sent audio|The user sent|Internal notification)/i;

/**
 * A name made safe to sit inside a `[name]` label: one line, without control characters or the
 * label's own delimiters, so a name can neither end the label early nor forge a second one,
 * without `@`, by which a group's message picks the Bots that answer, and without `~`, with which
 * Hermes takes a leaked paste marker and the bracket before it out of a message. Never empty.
 */
export function labelName(name: string): string {
  const clean = name
    .replace(/[\p{Cc}\p{Cs}\p{Co}\p{Cn}[\]|@~]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ")
    .slice(0, NAME_MAX)
    .trim();
  return SHOWN.test(clean) && !MARK_NAME.test(clean) ? clean : NAMELESS;
}

/**
 * The message as Hermes receives it from a person in a chat several people share: `[Name] text`,
 * the label Hermes itself puts on a shared session's messages, so the Bot sees who wrote each one
 * and the stored transcript keeps it. The label also keeps the words from being read as a command
 * or as a turn of the server's own, so every message of a person has one.
 */
export function labelled(author: Author, text: string): string {
  const label = `[${labelName(author.name)}]`;
  return text ? `${label} ${personWords(text)}` : label;
}

/** The author a message's label names and the message without it; null for an unlabelled one. */
export function readLabel(text: string): { name: string; text: string } | null {
  const match = LABEL.exec(text);
  const name = match?.[1]?.trim();
  if (!match || !name) return null;
  return { name, text: text.slice(match[0].length) };
}

/**
 * The message without the label that names `name`, as `labelled` put it on; any other text as it
 * is, so a message that starts with a bracket of its own ("[x] done") keeps it.
 */
export function unlabelled(text: string, name: string): string {
  const label = readLabel(text);
  return label && label.name === labelName(name) ? label.text : text;
}

// Hermes runs queued messages of one author as one turn and stores them as one row, joined by a
// blank line; results that came back meanwhile join too, each part then marked as the person's or
// as a note for the model (`gateway/session_queue_batch.py` `_join`).
const PERSON_PART = "[User message]\n";
const PART_START = /\n\n(?=\[(?:User message|Internal notification, not user input)\]\n)/;

/** The person's parts of a stored row Hermes joined with results, in order; other text as it is. */
export function personParts(text: string): string {
  if (!text.startsWith(PERSON_PART)) return text;
  return text
    .split(PART_START)
    .filter((part) => part.startsWith(PERSON_PART))
    .map((part) => part.slice(PERSON_PART.length))
    .join("\n\n");
}

/**
 * A joined message read after its first label: the labels the same author's later parts open with
 * are dropped, so `a\n\n[Name] b` reads `a\n\nb`.
 */
export function withoutRepeatedLabels(text: string, name: string): string {
  return text.split(`\n\n[${name}] `).join("\n\n");
}

/**
 * The submission id of a person's message: their author id, then a fresh id. Hermes stores it on
 * the message's row (`display_metadata.submission_id`), which ties the row to the person.
 */
export function authoredSubmission(
  author: Author | undefined,
  operation: string = randomUUID(),
): string {
  if (operation.includes("/")) throw new Error("A submission operation cannot name an author");
  return author && PERSON_ID.test(author.id) ? `${author.id}/${operation}` : operation;
}

/**
 * The submission id of a message stored without its label: the author's name stands in the id
 * instead. Only the server writes these ids, so no words of a message can claim another name.
 */
export function signedSubmission(author: Author, operation?: string): string {
  if (!PERSON_ID.test(author.id)) throw new Error("Only a person's message can be signed");
  const name = encodeURIComponent(labelName(author.name));
  return `${authoredSubmission(author, operation)}/${name}`;
}

/** `text` as `labelled` would have stored it, when `submission` signs it; any other text as it is. */
export function labelSigned(text: string, submission: unknown): string {
  if (typeof submission !== "string" || !submissionAuthor(submission)) return text;
  const name = submission.split("/")[2];
  return name ? `[${decodeURIComponent(name)}] ${text}` : text;
}

/** The author id a stored row's submission id carries; null for any other submission. */
export function submissionAuthor(submission: unknown): string | null {
  if (typeof submission !== "string") return null;
  const id = submission.split("/", 1)[0] ?? "";
  return submission.includes("/") && PERSON_ID.test(id) ? id : null;
}
