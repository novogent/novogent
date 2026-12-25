import { useRepairs, useWaiting, useWaitItems as useItems } from "@novogent/core/queries";

import { needKind } from "@/components/roster/row";
import { useShell } from "@/components/shell/shell-context";

/** Adds what an owner has to repair to what waits; one that works again only offers to run things. */
function useWithRepairs<T extends { count: number }>(waiting: T) {
  const repairs = useRepairs();
  const open = repairs.filter((repair) => !repair.fixed).length;
  return { ...waiting, repairs, count: waiting.count + open };
}

/** What waits for the person, as For you lists it. */
export const useForYou = () => useWithRepairs(useWaiting(useShell()));

/** For you's list, newest first: every waiting item, with the asks' own answered state. */
export const useWaitItems = () => useWithRepairs(useItems(useShell(), needKind));
