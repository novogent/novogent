/** The part of a key-value store drafts need: the web's localStorage fits it. */
export interface DraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const key = (botId: string) => `novogent:draft:${botId}`;

/**
 * A Bot's unsent message, kept on this device only. Storage that refuses (private mode, quota)
 * reads as no draft and drops the write; a draft is a convenience, never the only copy of a sent
 * message.
 */
export function draftStore(storage: DraftStorage | null) {
  return {
    read(botId: string): string {
      try {
        return storage?.getItem(key(botId)) ?? "";
      } catch {
        return "";
      }
    },
    write(botId: string, text: string): void {
      try {
        if (text.trim()) storage?.setItem(key(botId), text);
        else storage?.removeItem(key(botId));
      } catch {
        // Unwritable storage keeps the draft in memory only.
      }
    },
  };
}

const QUOTE_CHARS = 500;

/**
 * A reply quoted at the top of the draft, as Markdown the Bot reads as a quote; a long reply is cut
 * to its start, since the Bot has the whole reply in its chat anyway.
 */
export function quoteInDraft(reply: string, draft: string): string {
  const text = reply.trim();
  const cut = text.length > QUOTE_CHARS ? `${text.slice(0, QUOTE_CHARS).trimEnd()}…` : text;
  const quote = cut
    .split("\n")
    .map((line) => (line ? `> ${line}` : ">"))
    .join("\n");
  return `${quote}\n\n${draft.trimStart()}`;
}
