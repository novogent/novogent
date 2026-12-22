import { followAccess } from "@novogent/auth/bot-access";
import type { Database } from "@novogent/db";
import { session } from "@novogent/db/schema/auth";
import { ORPCError } from "@orpc/server";
import { and, eq, gt } from "drizzle-orm";

import type { Decided } from "../access/enforce";

/** How often a stream reads its sign-in again: a closed device announces nothing here. */
const SIGN_IN_CHECK_MS = 30_000;

/** Refuses once the sign-in that opened the stream is gone or past its end. */
async function requireSignIn(db: Database, opened: NonNullable<Decided["session"]>) {
  const [open] = await db
    .select({ id: session.id })
    .from(session)
    .where(
      and(
        eq(session.id, opened.session.id),
        eq(session.userId, opened.user.id),
        gt(session.expiresAt, new Date()),
      ),
    );
  if (!open) throw new ORPCError("UNAUTHORIZED");
}

/**
 * Passes a stream on while its caller may still have it. `stands` decides again after every change
 * of access and conversation, and every `every` milliseconds together with the sign-in that opened
 * the stream; a refusal ends the stream at once, before another event goes out.
 */
export async function* whileAllowed<T>(
  db: Database,
  stands: () => Promise<Pick<Decided, "session">>,
  stream: AsyncIterable<T>,
  every: number = SIGN_IN_CHECK_MS,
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
        const { session: opened } = await stands();
        if (opened) await requireSignIn(db, opened);
      }
    } catch (error) {
      refusal = { error };
      wake?.(error);
    } finally {
      checking = false;
    }
  };
  const release = followAccess(db, () => void check());
  const timer = setInterval(() => void check(), every);
  timer.unref();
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
    clearInterval(timer);
    release();
    void Promise.resolve(events.return?.()).catch(() => undefined);
  }
}
