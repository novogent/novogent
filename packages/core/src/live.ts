/** Longest pause between two attempts to open a live stream again. */
const RECONNECT_MAX_MS = 15_000;

/**
 * Longest silence a live stream may keep before it counts as dead. The server writes at least
 * every 5 s (oRPC's keep-alive comment on an idle stream), so this allows for three missed beats.
 */
export const LIVE_SILENCE_MS = 20_000;

/** The person may not do this, or no longer: the server refused it and changed nothing. */
export const isRefused = (error: unknown): boolean =>
  error instanceof Object &&
  "code" in error &&
  (error.code === "FORBIDDEN" || error.code === "NOT_FOUND");

/** True for the API's answer that what a call names does not exist (a deleted Bot, group or topic). */
export const isNotFound = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error.code === "NOT_FOUND" || error.code === "GONE");

type Waker = (restart: boolean) => void;
const wakers = new Set<Waker>();

/** Set while the app rests: what its streams wait for, and what ends the wait. */
let rest: { over: Promise<void>; end: () => void } | null = null;

/**
 * Ends every live stream until `wakeLiveStreams`, for an app the system is about to freeze. None of
 * them counts as dropped, so a screen looks the same when the person comes back.
 */
export function restLiveStreams(): void {
  if (rest) return;
  let end = () => {};
  const over = new Promise<void>((resolve) => (end = resolve));
  rest = { over, end };
  for (const wake of wakers) wake(true);
}

/**
 * Tells every live stream that now is a good moment to be connected: the device came back online,
 * or the app came back into view. A stream waiting out its pause connects at once. With `restart`,
 * one that looks open starts over too, since a connection that died while the device slept or
 * changed networks never errors on its own.
 */
export function wakeLiveStreams(restart: boolean): void {
  rest?.end();
  rest = null;
  // A paused stream's waker removes itself as it runs, which a Set allows during iteration.
  for (const wake of wakers) wake(restart);
}

/** Wakes one stream kept by `keepLive` the way `wakeLiveStreams` wakes them all. */
export interface StreamWaker {
  wake?: Waker;
}

/** One connection of a live stream. */
export interface LiveSession {
  /** Aborts when this connection should end: the caller stopped, or a wake restarts it. */
  signal: AbortSignal;
  /** Called once the stream is open, so the next drop starts again from the shortest pause. */
  opened: () => void;
}

/**
 * Keeps one live stream open until `signal` aborts or `done` says so. Each connection runs in
 * `session`; after a drop, `dropped` runs and a growing, jittered pause passes before the next
 * attempt. A restart from `wakeLiveStreams` connects again at once and does not count as a drop.
 */
export async function keepLive(
  signal: AbortSignal,
  session: (live: LiveSession) => Promise<void>,
  options: { dropped?: () => void | Promise<void>; done?: () => boolean; waker?: StreamWaker } = {},
): Promise<void> {
  let tries = 0;
  while (!signal.aborted && !options.done?.()) {
    if (rest) {
      await rest.over;
      continue;
    }
    const attempt = new AbortController();
    let restarted = false;
    const stop = () => attempt.abort();
    const wake: Waker = (restart) => {
      if (!restart) return;
      restarted = true;
      attempt.abort();
    };
    signal.addEventListener("abort", stop);
    wakers.add(wake);
    if (options.waker) options.waker.wake = wake;
    try {
      await session({
        signal: attempt.signal,
        opened: () => {
          tries = 0;
        },
      });
    } catch {
      // Dropped or refused: the pause below decides when to try again.
    } finally {
      wakers.delete(wake);
      if (options.waker) options.waker.wake = undefined;
      signal.removeEventListener("abort", stop);
    }
    if (signal.aborted || options.done?.()) return;
    if (restarted) continue;
    await options.dropped?.();
    tries += 1;
    const delay = Math.min(RECONNECT_MAX_MS, 500 * 2 ** Math.min(tries, 5));
    await pause(delay * (0.85 + Math.random() * 0.3), signal, options.waker);
  }
}

/** Resolves after `ms`, or sooner when `signal` aborts or a wake says to connect now. */
function pause(ms: number, signal: AbortSignal, waker?: StreamWaker): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      wakers.delete(done);
      if (waker?.wake === done) waker.wake = undefined;
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    wakers.add(done);
    if (waker) waker.wake = done;
    signal.addEventListener("abort", done, { once: true });
  });
}

/**
 * A live stream's response whose body errors after `silenceMs` without a byte, so the reader's
 * reconnect runs. A connection that died without closing (a sleeping laptop, a network that changed
 * underneath) never errors on its own; the server's keep-alive bytes stop arriving instead. Other
 * responses pass through unchanged.
 */
export function watchSilence(response: Response, silenceMs = LIVE_SILENCE_MS): Response {
  if (!response.body || !response.headers.get("content-type")?.includes("text/event-stream")) {
    return response;
  }
  const source = response.body.getReader();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const body = new ReadableStream<Uint8Array>({
    // Pulled as soon as the stream exists and after every chunk, so the window runs throughout.
    async pull(controller) {
      timer = setTimeout(() => {
        controller.error(new Error("The live stream went silent."));
        void source.cancel().catch(() => undefined);
      }, silenceMs);
      try {
        const { done, value } = await source.read();
        if (done) controller.close();
        else controller.enqueue(value);
      } catch (error) {
        controller.error(error);
      } finally {
        clearTimeout(timer);
      }
    },
    cancel(reason) {
      clearTimeout(timer);
      return source.cancel(reason);
    },
  });
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}
