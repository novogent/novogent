import { followAccess } from "@novogent/auth/bot-access";
import type { Database } from "@novogent/db";

/**
 * Passes a stream on while its caller may still have it. `stands` decides again after every change
 * of access and conversation; its refusal ends the stream at once, before another event goes out.
 */
export async function* whileAllowed<T>(
  db: Database,
  stands: () => Promise<unknown>,
  stream: AsyncIterable<T>,
): AsyncGenerator<T, void, undefined> {
  const events = stream[Symbol.asyncIterator]();
  let refusal: { error: unknown } | null = null;
  let wake: ((error: unknown) => void) | null = null;
  let checking = false;
  let again = false;
  const check = async () => {
    again = true;
    if (checking) return;
    checking = true;
    try {
      while (again) {
        again = false;
        await stands();
      }
    } catch (error) {
      refusal = { error };
      wake?.(error);
    } finally {
      checking = false;
    }
  };
  const release = followAccess(db, () => void check());
  try {
    for (;;) {
      const next = await new Promise<IteratorResult<T>>((resolve, reject) => {
        if (refusal) return reject(refusal.error);
        wake = reject;
        events.next().then(resolve, reject);
      });
      if (next.done) return;
      // An event that arrives while access is read again waits for the answer.
      while (checking) await new Promise((resolve) => setTimeout(resolve, 5));
      if (refusal) throw (refusal as { error: unknown }).error;
      yield next.value;
    }
  } finally {
    release();
    void Promise.resolve(events.return?.()).catch(() => undefined);
  }
}
