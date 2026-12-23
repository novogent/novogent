import { mapEventIterator } from "@orpc/client";

/** Values a stream keeps for a reader that is behind; past it the reader has stopped reading. */
export const STREAM_BACKLOG = 10_000;

const isStream = (output: unknown): output is AsyncIterator<unknown> =>
  typeof output === "object" && output !== null && Symbol.asyncIterator in output;

/**
 * Tells `failed` why a procedure's stream broke off. The call itself has answered by then, so the
 * handler's own error interceptor never sees it. Any other output passes through as it is.
 */
export const watchStream = (output: unknown, failed: (error: unknown) => void): unknown =>
  isStream(output)
    ? mapEventIterator(output, {
        value: async (value) => value,
        error: async (error) => {
          failed(error);
          return error;
        },
      })
    : output;

/**
 * Turns a listener subscription into an async stream that ends when `signal` aborts. `initial`
 * is yielded first, so a subscriber sees the current state before the changes that follow it. A
 * reader too far behind gets an error in place of the rest, so that it subscribes again.
 */
export async function* streamFrom<T>(
  subscribe: (listener: (value: T) => void) => () => void,
  signal: AbortSignal | undefined,
  initial: readonly T[] = [],
): AsyncGenerator<T> {
  const queue: T[] = [...initial];
  let wake: (() => void) | null = null;
  let behind = false;
  const unsubscribe = subscribe((value) => {
    if (behind) return;
    if (queue.length >= Math.max(STREAM_BACKLOG, initial.length * 2)) {
      behind = true;
      queue.length = 0;
      unsubscribe();
    } else queue.push(value);
    wake?.();
  });
  const onAbort = () => wake?.();
  signal?.addEventListener("abort", onAbort);
  try {
    while (!signal?.aborted) {
      if (behind) throw new Error("The stream was not read in time.");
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
