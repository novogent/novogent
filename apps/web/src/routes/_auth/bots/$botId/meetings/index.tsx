import { createFileRoute } from "@tanstack/react-router";

import { MeetingsScreen } from "@/components/meetings/list-screen";

export const Route = createFileRoute("/_auth/bots/$botId/meetings/")({
  component: MeetingsRoute,
});

function MeetingsRoute() {
  const { botId } = Route.useParams();
  return <MeetingsScreen key={botId} botId={botId} />;
}
