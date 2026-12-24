import { useWelcomeStart } from "@novogent/core/queries";
import { createFileRoute } from "@tanstack/react-router";

import { SetupWait } from "@/components/onboarding/getting-ready";
import { useWelcomeDevice } from "@/components/onboarding/setup";
import { WelcomeScene } from "@/components/onboarding/welcome-scene";

export const Route = createFileRoute("/_auth/welcome/")({
  component: WelcomeScreen,
});

/**
 * "Meet Novogent", once per browser. Get started goes to the first step still missing; someone who
 * has seen it here goes there straight away. While Hermes has not answered yet, the wait shows.
 */
function WelcomeScreen() {
  const { setup, started, begin } = useWelcomeStart(useWelcomeDevice());
  if (!started) return <WelcomeScene onStart={begin} />;
  return setup.data ? null : <SetupWait setup={setup} />;
}
