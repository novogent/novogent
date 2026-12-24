import type { WelcomeStep, WelcomeTarget } from "@novogent/core";
import { useSetupStep, WELCOME_PATHS, type WelcomeDevice } from "@novogent/core/queries";

import { swap } from "@/lib/go";
import { useSession } from "@/lib/session";

/** Moves to a step, or out of the welcome, in place of the current page. */
export const welcomeGo = (target: WelcomeTarget) => swap(WELCOME_PATHS[target]);

/** How the welcome moves and remembers in this workspace on this phone. */
export function useWelcomeDevice(): WelcomeDevice {
  return { storage: useSession().storage, go: welcomeGo };
}

/** The setup state for `step`, moving on when the step no longer fits. */
export function useStep(step: WelcomeStep, options?: Parameters<typeof useSetupStep>[2]) {
  return useSetupStep(step, useWelcomeDevice(), options);
}
