import {
  useReachedLimits,
  useReminders,
  useRepairs,
  useRepeats,
  useWaiting,
  useWaitItems as useItems,
} from "@novogent/core/queries";

import { needKind } from "@/components/roster/row";
import { useShell } from "@/components/shell/shell-context";

/**
 * Adds what an owner has to repair and the person's due reminders to what waits; a repair that works
 * again only offers to run things.
 */
function useWithOwn<T extends { count: number }>(waiting: T) {
  const { repairs, unread: repairsUnread, reread: rereadRepairs } = useRepairs();
  const open = repairs.filter((repair) => !repair.fixed).length;
  const limits = useReachedLimits();
  const repeats = useRepeats();
  const reminders = useReminders();
  return {
    ...waiting,
    repairs,
    repairsUnread,
    rereadRepairs,
    limits,
    repeats,
    reminders,
    count: waiting.count + open + limits.length + repeats.length + reminders.due.length,
  };
}

/** What waits for the person, as For you lists it. */
export const useForYou = () => useWithOwn(useWaiting(useShell()));

/** For you's list, newest first: every waiting item, with the asks' own answered state. */
export const useWaitItems = () => useWithOwn(useItems(useShell(), needKind));
