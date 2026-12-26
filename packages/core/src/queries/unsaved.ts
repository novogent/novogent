import { useCallback, useSyncExternalStore } from "react";

import { type Api, useApi } from "./api.ts";

// What a person typed into a page and has not saved, by the place it belongs to. It lives as long
// as the app is open, so a look at another page costs nothing they wrote. Each workspace has its own.
const kept = new Map<Api["client"], Map<string, unknown>>();
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const tell = () => {
  for (const listener of listeners) listener();
};

/** Whether anything typed waits to be saved, which loading the app again would lose. */
export const holdsUnsaved = (): boolean => [...kept.values()].some(({ size }) => size > 0);

/** Lets go of everything typed and not saved: the person signed out here. */
export function forgetUnsaved(): void {
  kept.clear();
  tell();
}

/**
 * What is typed at `place` and not saved yet, null while nothing is. It stays when the page is left
 * and is there again when the person comes back; setting null lets go of it.
 */
export function useUnsaved<T>(
  place: string,
): [T | null, (next: T | null | ((now: T | null) => T | null)) => void] {
  const { client } = useApi();
  // A place belongs to one page, which writes one shape there.
  const read = useCallback(
    () => (kept.get(client)?.get(place) as T | undefined) ?? null,
    [client, place],
  );
  const value = useSyncExternalStore(subscribe, read, read);
  const set = useCallback(
    (next: T | null | ((now: T | null) => T | null)) => {
      const now = read();
      const after = typeof next === "function" ? (next as (now: T | null) => T | null)(now) : next;
      const here = kept.get(client) ?? new Map<string, unknown>();
      if (after === null) here.delete(place);
      else here.set(place, after);
      kept.set(client, here);
      tell();
    },
    [client, place, read],
  );
  return [value, set];
}
