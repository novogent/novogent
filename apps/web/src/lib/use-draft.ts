import { DRAFT_MAX_CHARS } from "@novogent/api/schemas/drafts";
import {
  syncedDrafts,
  type DraftAccount,
  type DraftContent,
  type DraftQuote,
} from "@novogent/core";
import { useCallback, useEffect, useRef, useState } from "react";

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

/**
 * The unsent message of a chat, topic or group with the passages it quotes, kept on this device and in the person's account:
 * what another device left there shows when the chat opens or the page comes back to the front.
 * `brought` is a text the page was opened with, which takes the place of the kept one.
 */
export function useDraft(
  chat: string,
  brought?: string,
): DraftContent & {
  setText: (text: string) => void;
  setQuotes: (change: (quotes: DraftQuote[]) => DraftQuote[]) => void;
} {
  const [draft, set] = useState<DraftContent>(() => {
    const kept = drafts.read(chat);
    return brought === undefined ? kept : { ...kept, text: brought };
  });
  // Read by the writers below, which may run twice before the next render.
  const now = useRef(draft);
  const show = useCallback((next: DraftContent) => {
    now.current = next;
    set(next);
  }, []);
  const opening = useRef(brought);
  useEffect(() => {
    if (opening.current !== undefined) drafts.write(chat, now.current);
    else show(drafts.read(chat));
    opening.current = undefined;
    let here = true;
    const take = () =>
      void drafts.pull(chat).then((next) => {
        if (here && next !== null) show(next);
      });
    const turned = () => (document.visibilityState === "visible" ? take() : drafts.flush(last));
    take();
    document.addEventListener("visibilitychange", turned);
    return () => {
      here = false;
      document.removeEventListener("visibilitychange", turned);
    };
  }, [chat, show]);
  const write = useCallback(
    (change: Partial<DraftContent>) => {
      const next = { ...now.current, ...change };
      show(next);
      drafts.write(chat, next);
    },
    [chat, show],
  );
  const setText = useCallback((text: string) => write({ text }), [write]);
  const setQuotes = useCallback(
    (change: (quotes: DraftQuote[]) => DraftQuote[]) =>
      write({ quotes: change(now.current.quotes) }),
    [write],
  );
  return { ...draft, setText, setQuotes };
}
