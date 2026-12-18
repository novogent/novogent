import type { TimelineEntry } from "./timeline.ts";

/** The longest export file name, before its extension. */
const MAX_NAME = 83;

/**
 * The file an exported chat is saved as: the title cut at a word to at most 83 characters, with
 * characters file systems refuse taken out, then `.extension`; "Chat" when nothing usable is left.
 */
export function exportFileName(title: string, extension: string): string {
  const clean = title
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\p{Cc}/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "");
  if (!clean) return `Chat.${extension}`;
  if (clean.length <= MAX_NAME) return `${clean}.${extension}`;
  const cut = clean.slice(0, MAX_NAME + 1);
  const space = cut.lastIndexOf(" ");
  const name = (space > 0 ? cut.slice(0, space) : clean.slice(0, MAX_NAME)).trim();
  return `${name || "Chat"}.${extension}`;
}

export interface TranscriptWords {
  title: string;
  you: string;
  bot: string;
  /** A clock time and day as the chat shows them. */
  when: (at: number) => string;
  attachment: (name: string) => string;
}

/** The chat as Markdown: who said what and sent which file, and when. Steps and thinking are left out. */
export function chatMarkdown(entries: TimelineEntry[], words: TranscriptWords): string {
  const lines: string[] = [`# ${words.title}`, ""];
  for (const entry of entries) {
    if (entry.kind === "user") {
      lines.push(`**${words.you}**${entry.at !== null ? ` · ${words.when(entry.at)}` : ""}`, "");
      if (entry.text) lines.push(entry.text, "");
      for (const file of entry.attachments) lines.push(`- ${words.attachment(file.name)}`);
      if (entry.attachments.length) lines.push("");
    } else if (entry.kind === "turn") {
      const paragraphs = entry.groups.filter((group) => group.kind === "text");
      const text = paragraphs
        .map((group) => group.text)
        .join("\n\n")
        .trim();
      const files = paragraphs.flatMap((group) => group.files ?? []);
      if (!text && !files.length) continue;
      lines.push(
        `**${words.bot}**${entry.startedAt !== null ? ` · ${words.when(entry.startedAt)}` : ""}`,
        "",
      );
      if (text) lines.push(text, "");
      for (const file of files) lines.push(`- ${words.attachment(file.name)}`);
      if (files.length) lines.push("");
    }
  }
  return `${lines.join("\n").trimEnd()}\n`;
}
