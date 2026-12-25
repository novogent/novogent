import type { SnippetPart } from "../schemas/roster";

/** A file or folder a message names for the Bot, as Hermes stores it. */
const FILE_REFERENCE = /@file:(?:`([^`]*)`?|"([^"]*)"?|'([^']*)'?|(\S+))/g;

/**
 * A found message without what Hermes wrote into it for the Bot: the text of its attached files goes
 * unless the find is in there, and a file's reference reads as its name.
 */
function withoutFileNotes(raw: string): string {
  const [words = "", ...files] = raw.split("--- Attached Context ---");
  const shown = files.length === 0 || words.includes(">>>") ? words : files.join(" ");
  return shown.replace(FILE_REFERENCE, (_match, ...values: (string | undefined)[]) => {
    const path = values.slice(0, 4).find((value) => value !== undefined) ?? "";
    return path.split("/").pop() ?? path;
  });
}

/** ">>>pine<<<apple…" as pieces, the searched words marked; Hermes's "..." edges read as "…". */
export function snippetParts(raw: string): SnippetPart[] {
  const flat = withoutFileNotes(raw)
    .replace(/\s+/g, " ")
    .replace(/^\.\.\.\s*/, "…")
    .replace(/\s*\.\.\.$/, "…")
    .trim();
  const parts: SnippetPart[] = [];
  const marks = />>>(.*?)<<</g;
  let at = 0;
  for (let match = marks.exec(flat); match; match = marks.exec(flat)) {
    if (match.index > at) parts.push({ text: flat.slice(at, match.index), match: false });
    if (match[1]) parts.push({ text: match[1], match: true });
    at = match.index + match[0].length;
  }
  if (at < flat.length) parts.push({ text: flat.slice(at).replace(/>>>|<<</g, ""), match: false });
  return parts;
}
