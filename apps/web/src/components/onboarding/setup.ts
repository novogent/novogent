import type { SetupState } from "@novogent/api/schemas/setup";
import {
  canShow,
  firstMissing,
  parseWelcomeMemory,
  serializeWelcomeMemory,
  WELCOME_MEMORY_KEY,
  type WelcomeMemory,
  type WelcomeStep,
  type WelcomeTarget,
} from "@novogent/core";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect } from "react";

import { browserStorage } from "@/components/shell/browser";
import { orpc } from "@/utils/orpc";

/** The welcome's question to the server; short-lived, so a finished step is seen on the next read. */
export const setupQuery = () => ({
  ...orpc.setup.state.queryOptions(),
  staleTime: 15_000,
  retry: 1,
  meta: { ownErrorState: true },
});

export function useSetupState(refetchInterval?: number) {
  return useQuery({ ...setupQuery(), ...(refetchInterval ? { refetchInterval } : {}) });
}

/** What this browser remembers of the welcome (localStorage; private mode remembers nothing). */
export function readWelcomeMemory(): WelcomeMemory {
  return parseWelcomeMemory(browserStorage.getItem(WELCOME_MEMORY_KEY));
}

export function rememberWelcome(change: (memory: WelcomeMemory) => WelcomeMemory): WelcomeMemory {
  const next = change(readWelcomeMemory());
  browserStorage.setItem(WELCOME_MEMORY_KEY, serializeWelcomeMemory(next));
  return next;
}

const PATHS = {
  welcome: "/welcome",
  look: "/welcome/look",
  connect: "/welcome/connect",
  done: "/welcome/done",
  arrived: "/welcome/arrived",
  waiting: "/welcome/waiting",
  home: "/",
} as const satisfies Record<WelcomeTarget, string>;

/** Moves to a step, or out of the welcome, in place of the current page. */
export function useWelcomeGo() {
  const navigate = useNavigate();
  return useCallback(
    (target: WelcomeTarget) => void navigate({ to: PATHS[target], replace: true }),
    [navigate],
  );
}

/**
 * The setup state for `step`, moving on to the first step still missing when this one no longer
 * fits (a model got connected, the owner finished). `hold` keeps the step while it finishes its
 * own work and moves on by itself.
 */
export function useStep(
  step: WelcomeStep,
  { hold = false, refetchInterval }: { hold?: boolean; refetchInterval?: number } = {},
) {
  const setup = useSetupState(refetchInterval);
  const go = useWelcomeGo();
  const state: SetupState | undefined = setup.data;
  const fits = state ? canShow(step, state) : false;
  useEffect(() => {
    if (state && !fits && !hold) go(firstMissing(state, readWelcomeMemory()));
  }, [state, fits, hold, go]);
  return { setup, state: fits || hold ? state : undefined };
}
