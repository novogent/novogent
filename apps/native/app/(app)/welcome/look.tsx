import { useLooked } from "@novogent/core/queries";

import { LookStep } from "@/components/onboarding/look-step";
import { useWelcomeDevice } from "@/components/onboarding/setup";

/**
 * This phone's language and look, once; then the first step the company still has. It needs nothing
 * from Hermes, so it shows at once.
 */
export default function LookScreen() {
  return <LookStep onContinue={useLooked(useWelcomeDevice())} />;
}
