import { arrivals } from "@novogent/core";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { ArrivedScene } from "@/components/onboarding/arrived-scene";
import { SetupWait } from "@/components/onboarding/getting-ready";
import { useStep } from "@/components/onboarding/setup";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/welcome/arrived")({
  component: ArrivedScreen,
});

/** The Bots Hermes already has, gathering; then the roster, or the one Bot's chat. */
function ArrivedScreen() {
  const navigate = useNavigate();
  const { setup, state } = useStep("arrived");
  const list = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  if (!state || list.isPending)
    return setup.data && !list.isPending ? null : <SetupWait setup={setup} />;
  // Without the list, the main Bot still arrives from the setup answer.
  const bots = arrivals(state.bots, list.data ?? [state.main]);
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
