import type { WelcomeMemory, WelcomeStep, WelcomeTarget } from "@novogent/core";
import {
  rememberWelcome as remember,
  useSetupStep,
  WELCOME_PATHS,
  type WelcomeDevice,
} from "@novogent/core/queries";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";

import { browserStorage } from "@/components/shell/browser";

/** Changes what this browser remembers of the welcome (private mode remembers nothing). */
export const rememberWelcome = (change: (memory: WelcomeMemory) => WelcomeMemory): WelcomeMemory =>
  remember(browserStorage, change);

/** Moves to a step, or out of the welcome, in place of the current page. */
export function useWelcomeGo() {
  const navigate = useNavigate();
  return useCallback(
    (target: WelcomeTarget) => void navigate({ to: WELCOME_PATHS[target], replace: true }),
    [navigate],
  );
}

/** How the welcome moves and remembers in this browser. */
export function useWelcomeDevice(): WelcomeDevice {
  return { storage: browserStorage, go: useWelcomeGo() };
}

/** The setup state for `step`, moving on when the step no longer fits. */
export function useStep(step: WelcomeStep, options?: Parameters<typeof useSetupStep>[2]) {
  return useSetupStep(step, useWelcomeDevice(), options);
}
