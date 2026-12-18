import { createFileRoute } from "@tanstack/react-router";

import { MemoryScreen } from "@/components/memory/memory-screen";

export const Route = createFileRoute("/_auth/bots/$botId/memory")({
  component: MemoryRoute,
});

function MemoryRoute() {
  const { botId } = Route.useParams();
  return <MemoryScreen botId={botId} />;
}
