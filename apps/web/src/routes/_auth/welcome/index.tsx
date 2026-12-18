import { firstMissing } from "@novogent/core";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { SetupWait } from "@/components/onboarding/getting-ready";
import {
  readWelcomeMemory,
  rememberWelcome,
  useSetupState,
  useWelcomeGo,
} from "@/components/onboarding/setup";
import { WelcomeScene } from "@/components/onboarding/welcome-scene";

export const Route = createFileRoute("/_auth/welcome/")({
  component: WelcomeScreen,
});

/**
 * "Meet Novogent", once per browser. Get started goes to the first step still missing; someone who
 * has seen it here goes there straight away. While Hermes has not answered yet, the wait shows.
 */
function WelcomeScreen() {
  const setup = useSetupState();
  const go = useWelcomeGo();
  const [started, setStarted] = useState(() => readWelcomeMemory().seen);
  const state = setup.data;

  useEffect(() => {
    if (started && state) go(firstMissing(state, readWelcomeMemory()));
  }, [started, state, go]);

  if (!started) {
    return (
      <WelcomeScene
        onStart={() => {
          rememberWelcome((memory) => ({ ...memory, seen: true }));
          setStarted(true);
        }}
      />
    );
  }
  return state ? null : <SetupWait setup={setup} />;
}
