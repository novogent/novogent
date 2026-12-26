import { limitStanding, pleaStanding, repairStanding } from "@novogent/core";
import {
  useAskedOfMe,
  useForYouUnread,
  useLaterMessages,
  useMailNotices,
  useMissedRoutines,
  useNewShares,
  usePutOffs,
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
 * Adds what an owner has to repair, the person's due reminders, their messages and mails that did not go,
 * what colleagues ask of them and what people shared to what waits; a repair that works again only
 * offers to run things. What the person took off their list of these is in `removed` instead.
 */
function useWithOwn<T extends { count: number }>(waiting: T) {
  const { split } = usePutOffs();
  const { unread, reread } = useForYouUnread();
  const { here: repairs, away: repairsAway } = split(useRepairs(), repairStanding);
  const open = repairs.filter((repair) => !repair.fixed).length;
  const { here: limits, away: limitsAway } = split(useReachedLimits(), limitStanding);
  const { here: pleas, away: pleasAway } = split(useWorkPleas(), pleaStanding);
  const missed = useMissedRoutines();
  const repeats = useRepeats();
  const { suggestions } = useSendTrust();
  const offers = useRoutineOffers();
  const shares = useNewShares();
  const reminders = useReminders();
  const { unsent } = useLaterMessages();
  const { open: asked } = useAskedOfMe();
  const mail = useMailNotices();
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
    mail.length +
    asked.length;
  return {
    ...waiting,
    /** Whether a card of these stands on the page, a repair that works again included. */
    stands: own > 0 || repairs.length > 0,
    repairs,
    /** Something of these could not be read. */
    unread,
    reread,
    limits,
    pleas,
    missed,
    repeats,
    suggestions,
    offers,
    shares,
    reminders,
    unsent,
    mail,
    asked,
    removed: { repairs: repairsAway, limits: limitsAway, pleas: pleasAway },
    count: waiting.count + own,
  };
}

/** What waits for the person, as For you lists it. */
export const useForYou = () => useWithOwn(useWaiting(useShell()));

/** For you's list, newest first: every waiting item, with the asks' own answered state. */
export const useWaitItems = () => useWithOwn(useItems(useShell(), needKind));
