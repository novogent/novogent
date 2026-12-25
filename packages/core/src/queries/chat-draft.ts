import { useCallback, useEffect, useRef, useState } from "react";

import type { DraftContent, DraftQuote, syncedDrafts } from "../index.ts";

type Drafts = ReturnType<typeof syncedDrafts>;

/**
 * The unsent message of a chat, topic or group with the passages it quotes, kept in `drafts`: what
 * another device left there shows when the chat opens or the app comes back to the front, which
 * `watch` reports until its result is called. `watch` keeps its identity, and saves what waits when
 * the app leaves. `brought` is a text the page was opened with, which takes the place of the kept one.
 */
export function useSyncedDraft(
  drafts: Drafts,
  watch: (front: () => void) => () => void,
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
  const open = useRef(chat);
  useEffect(() => {
    open.current = chat;
    if (opening.current !== undefined) drafts.write(chat, now.current);
    else show(drafts.read(chat));
    opening.current = undefined;
    let here = true;
    const take = () =>
      void drafts.pull(chat).then((next) => {
        if (here && next !== null) show(next);
      });
    take();
    const stop = watch(take);
    return () => {
      here = false;
      stop();
    };
  }, [drafts, watch, chat, show]);
  const write = useCallback(
    (change: (held: DraftContent) => Partial<DraftContent>) => {
      // A message that comes back after the person moved on belongs to the chat it was written in.
      const here = open.current === chat;
      const held = here ? now.current : drafts.read(chat);
      const next = { ...held, ...change(held) };
      if (here) show(next);
      drafts.write(chat, next);
    },
    [drafts, chat, show],
  );
  const setText = useCallback((text: string) => write(() => ({ text })), [write]);
  // A link can bring its text while the chat is already open.
  const taken = useRef(brought);
  useEffect(() => {
    if (brought !== undefined && brought !== taken.current) setText(brought);
    taken.current = brought;
  }, [brought, setText]);
  const setQuotes = useCallback(
    (change: (quotes: DraftQuote[]) => DraftQuote[]) =>
      write((held) => ({ quotes: change(held.quotes) })),
    [write],
  );
  return { ...draft, setText, setQuotes };
}
