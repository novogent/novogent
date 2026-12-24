import { DRAFT_MAX_CHARS } from "@novogent/api/schemas/drafts";
import { syncedDrafts } from "@novogent/core";
import { useSyncedDraft } from "@novogent/core/queries";
import { AppState } from "react-native";

import { type Session, useSession } from "./session";

function openDrafts({ client, storage }: Session) {
  const account: Parameters<typeof syncedDrafts>[1] = {
    get: (chat) => client.drafts.get({ chat }),
    save: (chat, draft) => client.drafts.save({ chat, ...draft }),
  };
  const drafts = syncedDrafts(storage, account, DRAFT_MAX_CHARS);
  /** Reads again when the app comes to the front, and saves what waits when it leaves. */
  const watch = (front: () => void) => {
    const turned = AppState.addEventListener("change", (state) => {
      if (state === "active") front();
      else drafts.flush(account);
    });
    return () => turned.remove();
  };
  return { drafts, watch };
}

/** One keeper per sign-in, so a draft typed in one chat still saves after the person leaves it. */
const kept = new WeakMap<Session["client"], ReturnType<typeof openDrafts>>();

/** The unsent message of a chat, topic or group, kept on this phone and in the person's account. */
export function useDraft(chat: string, brought?: string) {
  const session = useSession();
  let held = kept.get(session.client);
  if (!held) {
    held = openDrafts(session);
    kept.set(session.client, held);
  }
  return useSyncedDraft(held.drafts, held.watch, chat, brought);
}
