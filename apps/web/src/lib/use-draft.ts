import { DRAFT_MAX_CHARS } from "@novogent/api/schemas/drafts";
import {
  MAX_QUOTES,
  NO_DRAFT,
  syncedDrafts,
  type DraftAccount,
  type DraftQuote,
} from "@novogent/core";
import { useSyncedDraft } from "@novogent/core/queries";

import { client, parting } from "@/utils/orpc";

import { deviceStorage } from "./device-storage";

const through = (api: typeof client): DraftAccount => ({
  get: (chat) => api.drafts.get({ chat }),
  save: (chat, draft) => api.drafts.save({ chat, ...draft }),
});
const drafts = syncedDrafts(
  typeof window === "undefined" ? null : deviceStorage(),
  through(client),
  DRAFT_MAX_CHARS,
);
const last = through(parting);

function watchPage(front: () => void): () => void {
  const turned = () => (document.visibilityState === "visible" ? front() : drafts.flush(last));
  document.addEventListener("visibilitychange", turned);
  return () => document.removeEventListener("visibilitychange", turned);
}

/** The unsent message of a chat, topic or group, kept on this device and in the person's account. */
export const useDraft = (chat: string, brought?: string) =>
  useSyncedDraft(drafts, watchPage, chat, brought);

/**
 * What a chat's composer holds, on another device too, with `text` after it, so nothing unsent is
 * lost.
 */
export async function afterDraft(chat: string, text: string): Promise<string> {
  await drafts.pull(chat);
  const held = drafts.read(chat).text.trimEnd();
  return held && held !== text ? `${held}\n\n${text}` : text;
}

/** Files on their way to the chat that opens next, by that chat; they live only in this window. */
const filesFor = new Map<string, File[]>();

/** Moves what stands unsent in one chat to another, newly opened one, with the files of its box. */
export function moveDraft(from: string, to: string, files: File[]): void {
  drafts.write(to, drafts.read(from));
  drafts.write(from, NO_DRAFT);
  if (files.length) filesFor.set(to, files);
}

/** The files that came along to `chat`, once. */
export function movedFiles(chat: string): File[] {
  const files = filesFor.get(chat) ?? [];
  filesFor.delete(chat);
  return files;
}

/**
 * Moves the quotes `which` picks from one unsent message to the end of another; false, with nothing
 * moved, when the other has no room for them.
 */
export async function moveQuotes(
  from: string,
  to: string,
  which: (quote: DraftQuote) => boolean,
): Promise<boolean> {
  // A list also reports a press on the choice it already has.
  if (from === to) return true;
  await drafts.pull(to);
  const here = drafts.read(from);
  const there = drafts.read(to);
  const moved = here.quotes.filter(which);
  if (there.quotes.length + moved.length > MAX_QUOTES) return false;
  if (!moved.length) return true;
  drafts.write(to, { ...there, quotes: [...there.quotes, ...moved] });
  drafts.write(from, { ...here, quotes: here.quotes.filter((quote) => !which(quote)) });
  return true;
}
