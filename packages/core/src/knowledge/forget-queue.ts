/** Timers the queue runs on; tests pass their own clock. */
export interface QueueTimers<H> {
  set: (run: () => void, ms: number) => H;
  clear: (handle: H) => void;
}

export interface ForgetQueueOptions {
  /**
   * The longest a forget waits for its undo. A screen releases it earlier, when its undo toast
   * closes, because a toast pauses while it is hovered or the page is hidden.
   */
  delayMs: number;
  /** Sends one forget and resolves once the list no longer has the entry. */
  commit: (id: string) => Promise<void>;
  /** A sent forget failed: the entry shows again and the person should hear why. */
  onFailed?: (id: string, error: unknown) => void;
}

/**
 * Forgets that wait for their undo. Hermes cannot put a forgotten memory entry back, so the undo
 * is the wait itself: the entry hides at once and its forget is sent only when the undo window
 * closes. Framework-free, so every client keeps the same rule.
 */
export interface ForgetQueue {
  /** Hides `id` now and sends its forget after the delay unless it is undone first. */
  forget(id: string): void;
  /** Takes back a forget that has not been sent yet; false once it has been. */
  undo(id: string): boolean;
  /** Sends a waiting forget now: its undo window closed. */
  release(id: string): void;
  /** Sends every waiting forget now, for a page that is going away. */
  flush(): Promise<void>;
  /** Drops every waiting forget without sending it, when everything is forgotten at once. */
  clear(): void;
  /** The ids a list hides: waiting for their undo or being sent. A new set after each change. */
  hidden(): ReadonlySet<string>;
  subscribe(listener: () => void): () => void;
}

/** A queue on the platform's own timers. */
export function createForgetQueue(options: ForgetQueueOptions): ForgetQueue {
  return createForgetQueueOn(options, {
    set: (run, ms) => setTimeout(run, ms),
    clear: (handle) => clearTimeout(handle),
  });
}

/** A queue on the given timers. */
export function createForgetQueueOn<H>(
  options: ForgetQueueOptions,
  timers: QueueTimers<H>,
): ForgetQueue {
  const waiting = new Map<string, H>();
  const sending = new Set<string>();
  const listeners = new Set<() => void>();
  let snapshot: ReadonlySet<string> = new Set();

  const changed = () => {
    snapshot = new Set([...waiting.keys(), ...sending]);
    for (const listener of listeners) listener();
  };

  const send = async (id: string) => {
    waiting.delete(id);
    sending.add(id);
    changed();
    try {
      await options.commit(id);
    } catch (error) {
      options.onFailed?.(id, error);
    } finally {
      sending.delete(id);
      changed();
    }
  };

  return {
    forget(id) {
      if (waiting.has(id) || sending.has(id)) return;
      waiting.set(
        id,
        timers.set(() => void send(id), options.delayMs),
      );
      changed();
    },
    undo(id) {
      const handle = waiting.get(id);
      if (handle === undefined) return false;
      timers.clear(handle);
      waiting.delete(id);
      changed();
      return true;
    },
    release(id) {
      const handle = waiting.get(id);
      if (handle === undefined) return;
      timers.clear(handle);
      void send(id);
    },
    async flush() {
      const ids = [...waiting.keys()];
      for (const handle of waiting.values()) timers.clear(handle);
      await Promise.all(ids.map(send));
    },
    clear() {
      for (const handle of waiting.values()) timers.clear(handle);
      waiting.clear();
      changed();
    },
    hidden: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
