import { useArrivals } from "@novogent/core/queries";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { ArrivedScene } from "@/components/onboarding/arrived-scene";
import { SetupWait } from "@/components/onboarding/getting-ready";
import { useStep } from "@/components/onboarding/setup";

export const Route = createFileRoute("/_auth/welcome/arrived")({
  component: ArrivedScreen,
});

/** The Bots Hermes already has, gathering; then the roster, or the one Bot's chat. */
function ArrivedScreen() {
  const navigate = useNavigate();
  const { setup, state } = useStep("arrived");
  const { pending, bots } = useArrivals(state);
  if (!state || !bots) return setup.data && !pending ? null : <SetupWait setup={setup} />;
  const only = bots.length === 1 ? bots[0] : undefined;
  return (
    <ArrivedScene
      bots={bots}
      chats={state.chats}
      onStart={() =>
        void (only
          ? navigate({ to: "/bots/$botId", params: { botId: only.id }, replace: true })
          : navigate({ to: "/", replace: true }))
      }
    />
  );
}
