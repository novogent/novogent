import { withSkipped } from "@novogent/core";
import { rememberWelcome } from "@novogent/core/queries";

import { SetupWait } from "@/components/onboarding/getting-ready";
import { useStep, welcomeGo } from "@/components/onboarding/setup";
import { WaitingNote } from "@/components/onboarding/waiting-note";
import { useSession } from "@/lib/session";

/** How often the note asks again whether the owner is done; it moves on by itself then. */
const RECHECK_MS = 10_000;

/** The note for everyone but the owner while the company is still being set up. */
export default function WaitingScreen() {
  const { storage } = useSession();
  const { setup, state } = useStep("waiting", { refetchInterval: RECHECK_MS });
  if (!state) return setup.data ? null : <SetupWait setup={setup} />;
  return (
    <WaitingNote
      state={state}
      onLookAround={() => {
        rememberWelcome(storage, (memory) => withSkipped(memory, "waiting"));
        welcomeGo("home");
      }}
    />
  );
}
