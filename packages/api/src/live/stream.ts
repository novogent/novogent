/**
 * Turns a listener subscription into an async stream that ends when `signal` aborts. `initial`
 * is yielded first, so a subscriber sees the current state before the changes that follow it.
 */
export async function* streamFrom<T>(
  subscribe: (listener: (value: T) => void) => () => void,
  signal: AbortSignal | undefined,
  initial: readonly T[] = [],
): AsyncGenerator<T> {
  const queue: T[] = [...initial];
  let wake: (() => void) | null = null;
  const unsubscribe = subscribe((value) => {
    queue.push(value);
    wake?.();
  });
  const onAbort = () => wake?.();
  signal?.addEventListener("abort", onAbort);
  try {
    while (!signal?.aborted) {
      const next = queue.shift();
      if (next !== undefined) {
        yield next;
        continue;
      }
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
      wake = null;
    }
  } finally {
    signal?.removeEventListener("abort", onAbort);
    unsubscribe();
  }
}
