import { createFileRoute } from "@tanstack/react-router";

import { ConnectStep } from "@/components/onboarding/connect-step";
import { SetupWait } from "@/components/onboarding/getting-ready";
import { useStep } from "@/components/onboarding/setup";

export const Route = createFileRoute("/_auth/welcome/connect")({
  component: ConnectScreen,
});

/** A model for the main Bot, for the owner while none works; anyone else moves on. */
function ConnectScreen() {
  const { setup, state } = useStep("connect");
  if (!state) return setup.data ? null : <SetupWait setup={setup} />;
  return <ConnectStep state={state} />;
}
