import { ConnectStep } from "@/components/onboarding/connect-step";
import { SetupWait } from "@/components/onboarding/getting-ready";
import { useStep } from "@/components/onboarding/setup";

/** A model for the main Bot, for the owner while none works; anyone else moves on. */
export default function ConnectScreen() {
  const { setup, state } = useStep("connect");
  if (!state) return setup.data ? null : <SetupWait setup={setup} />;
  return <ConnectStep state={state} />;
}
