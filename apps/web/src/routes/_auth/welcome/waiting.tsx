import { withSkipped } from "@novogent/core";
import { createFileRoute } from "@tanstack/react-router";

import { SetupWait } from "@/components/onboarding/getting-ready";
import { rememberWelcome, useStep, useWelcomeGo } from "@/components/onboarding/setup";
import { WaitingNote } from "@/components/onboarding/waiting-note";

export const Route = createFileRoute("/_auth/welcome/waiting")({
  component: WaitingScreen,
});

/** How often the note asks again whether the owner is done; it moves on by itself then. */
const RECHECK_MS = 10_000;

/** The note for everyone but the owner while the company is still being set up. */
function WaitingScreen() {
  const go = useWelcomeGo();
  const { setup, state } = useStep("waiting", { refetchInterval: RECHECK_MS });
  if (!state) return setup.data ? null : <SetupWait setup={setup} />;
  return (
    <WaitingNote
      state={state}
      onLookAround={() => {
        rememberWelcome((memory) => withSkipped(memory, "waiting"));
        go("home");
      }}
    />
  );
}
