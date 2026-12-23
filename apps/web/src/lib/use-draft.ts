import { DRAFT_MAX_CHARS } from "@novogent/api/schemas/drafts";
import { syncedDrafts, type DraftAccount } from "@novogent/core";
import { useCallback, useEffect, useRef, useState } from "react";

import { client, parting } from "@/utils/orpc";

import { deviceStorage } from "./device-storage";

const through = (api: typeof client): DraftAccount => ({
  get: (chat) => api.drafts.get({ chat }),
  save: (chat, text) => api.drafts.save({ chat, text }),
});
const drafts = syncedDrafts(
  typeof window === "undefined" ? null : deviceStorage(),
  through(client),
  DRAFT_MAX_CHARS,
);
const last = through(parting);

/**
 * The unsent message of a chat, topic or group, kept on this device and in the person's account:
 * what another device left there shows when the chat opens or the page comes back to the front.
 * `brought` is a text the page was opened with, which takes the place of the kept one.
 */
export function useDraft(chat: string, brought?: string): [string, (text: string) => void] {
  const [draft, show] = useState(() => brought ?? drafts.read(chat));
  const opening = useRef(brought);
  useEffect(() => {
    if (opening.current !== undefined) drafts.write(chat, opening.current);
    else show(drafts.read(chat));
    opening.current = undefined;
    let here = true;
    const take = () =>
      void drafts.pull(chat).then((text) => {
        if (here && text !== null) show(text);
      });
    const turned = () => (document.visibilityState === "visible" ? take() : drafts.flush(last));
    take();
    document.addEventListener("visibilitychange", turned);
    return () => {
      here = false;
      document.removeEventListener("visibilitychange", turned);
    };
  }, [chat]);
  const write = useCallback(
    (text: string) => {
      show(text);
      drafts.write(chat, text);
    },
    [chat],
  );
  return [draft, write];
}
