import { useRoutineToggle as useToggle } from "@novogent/core/queries";

import { parting } from "@/utils/orpc";

/**
 * Turning a routine on or off. Reloading after the switch moves must not cancel the write during
 * Bot verification, so it leaves on the client that outlives the page.
 */
export const useRoutineToggle = () => useToggle(parting.routines.setOn);
