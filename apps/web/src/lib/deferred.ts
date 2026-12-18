import { useSyncExternalStore } from "react";

/** A value loaded on first use, such as a module chunk, shared by every component that asks. */
export interface Deferred<T> {
  /** Starts the download once; a failed one rejects and the next call tries again. */
  load(): Promise<T>;
  /** `load` for an intent (a pointer or focus nearing a control): a failure is left to the use. */
  preload(): void;
  /** The value once it has arrived; the component renders again when it does. */
  useLoaded(): T | undefined;
}

export function deferred<T>(fetch: () => Promise<T>): Deferred<T> {
  let value: T | undefined;
  let pending: Promise<T> | null = null;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const load = () =>
    (pending ??= fetch().then(
      (loaded) => {
        value = loaded;
        for (const listener of listeners) listener();
        return loaded;
      },
      (error: unknown) => {
        pending = null;
        throw error;
      },
    ));
  return {
    load,
    preload: () => void load().catch(() => undefined),
    useLoaded: () => useSyncExternalStore(subscribe, () => value),
  };
}
