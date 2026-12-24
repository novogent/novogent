import { useArrivals } from "@novogent/core/queries";

import { ArrivedScene } from "@/components/onboarding/arrived-scene";
import { SetupWait } from "@/components/onboarding/getting-ready";
import { useStep } from "@/components/onboarding/setup";
import { swap } from "@/lib/go";

/** The Bots Hermes already has, gathering; then the list of Bots, or the one Bot's chat. */
export default function ArrivedScreen() {
  const { setup, state } = useStep("arrived");
  const { pending, bots } = useArrivals(state);
  if (!state || !bots) return setup.data && !pending ? null : <SetupWait setup={setup} />;
  const only = bots.length === 1 ? bots[0] : undefined;
  return (
    <ArrivedScene
      bots={bots}
      chats={state.chats}
      onStart={() => swap(only ? `/bots/${only.id}` : "/")}
    />
  );
}
