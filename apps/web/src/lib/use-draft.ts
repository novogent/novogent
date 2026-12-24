import { DRAFT_MAX_CHARS } from "@novogent/api/schemas/drafts";
import { syncedDrafts, type DraftAccount } from "@novogent/core";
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
