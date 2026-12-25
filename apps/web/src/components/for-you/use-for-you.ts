import {
  useAskedOfMe,
  useLaterMessages,
  useMissedRoutines,
  useNewShares,
  useReachedLimits,
  useReminders,
  useRepairs,
  useRepeats,
  useRoutineOffers,
  useSendTrust,
  useWaiting,
  useWaitItems as useItems,
  useWorkPleas,
} from "@novogent/core/queries";

import { needKind } from "@/components/roster/row";
import { useShell } from "@/components/shell/shell-context";

/**
 * Adds what an owner has to repair, the person's due reminders, their messages that could not go,
 * what colleagues ask of them and what people shared to what waits; a repair that works again only
 * offers to run things.
 */
function useWithOwn<T extends { count: number }>(waiting: T) {
  const { repairs, unread: repairsUnread, reread: rereadRepairs } = useRepairs();
  const open = repairs.filter((repair) => !repair.fixed).length;
  const limits = useReachedLimits();
  const pleas = useWorkPleas();
  const missed = useMissedRoutines();
  const repeats = useRepeats();
  const { suggestions } = useSendTrust();
  const offers = useRoutineOffers();
  const shares = useNewShares();
  const reminders = useReminders();
  const { unsent } = useLaterMessages();
  const { open: asked } = useAskedOfMe();
  const own =
    open +
    limits.length +
    pleas.length +
    missed.length +
    repeats.length +
    suggestions.length +
    offers.length +
    shares.count +
    reminders.due.length +
    unsent.length +
    asked.length;
  return {
    ...waiting,
    /** Whether a card of these stands on the page, a repair that works again included. */
    stands: own > 0 || repairs.length > 0,
    repairs,
    repairsUnread,
    rereadRepairs,
    limits,
    pleas,
    missed,
    repeats,
    suggestions,
    offers,
    shares,
    reminders,
    unsent,
    asked,
    count: waiting.count + own,
  };
}

/** What waits for the person, as For you lists it. */
export const useForYou = () => useWithOwn(useWaiting(useShell()));

/** For you's list, newest first: every waiting item, with the asks' own answered state. */
export const useWaitItems = () => useWithOwn(useItems(useShell(), needKind));
