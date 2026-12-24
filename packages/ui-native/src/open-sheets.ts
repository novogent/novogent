import { useEffect, useEffectEvent } from "react";

// What stands over the page in a window of the system's own: sheets, the menu, a picture. A page
// opened from outside, by a call or a notification, would open under them, and iOS shows no second
// window over the first.

const closers = new Map<object, () => void>();
const listeners = new Set<() => void>();
/** The longest wait for a sheet that will not close, such as one that asks about unsaved words. */
const WAIT_MS = 1200;
/** How long the system takes to put away a window that is no longer drawn. */
const SETTLE_MS = 80;

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Counts this window among the open ones while it is `shown`. */
export function useOpenSheet(shown: boolean, onClose: () => void): void {
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (!shown) return;
    const mine = {};
    closers.set(mine, () => close());
    return () => {
      closers.delete(mine);
      for (const listener of listeners) listener();
    };
  }, [shown]);
}

/** Closes everything that stands over the page; resolves once it has left. */
export async function closeSheets(): Promise<void> {
  if (closers.size === 0) return;
  let heard = () => {};
  const gone = new Promise<void>((done) => {
    heard = () => {
      if (closers.size === 0) done();
    };
  });
  listeners.add(heard);
  for (const close of [...closers.values()].toReversed()) close();
  await Promise.race([gone, pause(WAIT_MS)]);
  listeners.delete(heard);
  await pause(SETTLE_MS);
}
