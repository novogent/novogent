import { useCallback, useSyncExternalStore } from "react";

const key = (botId: string) => `novogent:read-aloud:${botId}`;
const listeners = new Set<() => void>();
const listen = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
};
function stored(botId: string): boolean {
  try {
    return localStorage.getItem(key(botId)) === "on";
  } catch {
    return false;
  }
}

/** Whether this device reads a Bot's replies aloud as they finish; off until somebody turns it on. */
export function useReadsReplies(botId: string): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    listen,
    () => stored(botId),
    () => false,
  );
  const set = useCallback(
    (next: boolean) => {
      try {
        if (next) localStorage.setItem(key(botId), "on");
        else localStorage.removeItem(key(botId));
      } catch {
        // Storage that refuses keeps the choice off.
      }
      for (const listener of listeners) listener();
    },
    [botId],
  );
  return [on, set];
}
