import type { AppRouterClient } from "@novogent/api/routers/index";
import { MARKED_UNREAD, type SeenMarks } from "@novogent/api/schemas/seen";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";

import { SeenStore } from "../seen.ts";

const stores = new WeakMap<AppRouterClient, SeenStore>();

/** The one store of a client, so the roster, the groups and the topics write through one queue. */
function storeOf(client: AppRouterClient): SeenStore {
  let store = stores.get(client);
  if (!store) stores.set(client, (store = new SeenStore(client)));
  return store;
}

/** How far the person read each conversation, on every device alike; null until the server said. */
export function useSeen(client: AppRouterClient): { marks: SeenMarks | null; store: SeenStore } {
  const store = storeOf(client);
  const marks = useSyncExternalStore(store.subscribe, store.current, store.current);
  return useMemo(() => ({ marks, store }), [marks, store]);
}

/**
 * The conversation on screen reads as seen when it opens and each time it moves on to a later `at`.
 * One marked as unread while it is open stays marked, because it did not open again.
 */
export function useSeenWhileOpen(
  store: SeenStore,
  chat: string | null,
  at: number | null | undefined,
): void {
  const last = useRef<{ chat: string; at: number } | null>(null);
  useEffect(() => {
    if (chat === null) {
      last.current = null;
      return;
    }
    if (at === null || at === undefined) return;
    if (last.current?.chat === chat && last.current.at >= at) return;
    last.current = { chat, at };
    store.read(chat, at);
  }, [store, chat, at]);
}

/**
 * Opening a topic takes off the mark its person set by hand. A topic has no other mark, because its
 * list says when each last moved and which one works.
 */
export function useOpenedTopic(client: AppRouterClient, topic: string | null): void {
  const { marks, store } = useSeen(client);
  const marked = topic !== null && marks?.[topic] === MARKED_UNREAD;
  const opened = useRef<string | null>(null);
  const known = marks !== null;
  useEffect(() => {
    if (!known || opened.current === topic) return;
    opened.current = topic;
    if (topic !== null && marked) store.read(topic, 0);
  }, [store, topic, marked, known]);
}
