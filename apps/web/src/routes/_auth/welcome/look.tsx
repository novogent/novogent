import { firstMissing, withLooked } from "@novogent/core";
import { createFileRoute } from "@tanstack/react-router";

import { LookStep } from "@/components/onboarding/look-step";
import { rememberWelcome, useSetupState, useWelcomeGo } from "@/components/onboarding/setup";

export const Route = createFileRoute("/_auth/welcome/look")({
  component: LookScreen,
});

/**
 * This device's language and look, once; then the first step the company still has. It needs
 * nothing from Hermes, so it shows at once; without Hermes's answer yet, the welcome waits for it.
 */
function LookScreen() {
  const setup = useSetupState();
  const go = useWelcomeGo();
  return (
    <LookStep
      onContinue={() => {
        const memory = rememberWelcome(withLooked);
        go(setup.data ? firstMissing(setup.data, memory) : "welcome");
      }}
    />
  );
}
