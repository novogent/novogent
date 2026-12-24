import { useLooked } from "@novogent/core/queries";
import { createFileRoute } from "@tanstack/react-router";

import { LookStep } from "@/components/onboarding/look-step";
import { useWelcomeDevice } from "@/components/onboarding/setup";

export const Route = createFileRoute("/_auth/welcome/look")({
  component: LookScreen,
});

/**
 * This device's language and look, once; then the first step the company still has. It needs
 * nothing from Hermes, so it shows at once; without Hermes's answer yet, the welcome waits for it.
 */
function LookScreen() {
  return <LookStep onContinue={useLooked(useWelcomeDevice())} />;
}
