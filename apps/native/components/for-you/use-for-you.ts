import { useWaiting, useWaitItems as useItems } from "@novogent/core/queries";

import { needKind } from "@/components/roster/row";
import { useShell } from "@/components/shell/shell-context";

/** What waits for the person, as For you lists it. */
export const useForYou = () => useWaiting(useShell());

/** For you's list, newest first: every waiting item, with the asks' own answered state. */
export const useWaitItems = () => useItems(useShell(), needKind);
