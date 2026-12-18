import { createFileRoute } from "@tanstack/react-router";

import { ActionsScreen } from "@/components/actions/actions-screen";

export const Route = createFileRoute("/_auth/bots/$botId/actions")({
  component: ActionsRoute,
});

function ActionsRoute() {
  const { botId } = Route.useParams();
  return <ActionsScreen botId={botId} />;
}
