import { useWaitItems as useItems } from "@novogent/core/queries";

import { needKind } from "@/components/roster/row";
import { useShell } from "@/components/shell/shell-context";

/** For you's list, newest first: every waiting item, with the asks' own answered state. */
export const useWaitItems = () => useItems(useShell(), needKind);
