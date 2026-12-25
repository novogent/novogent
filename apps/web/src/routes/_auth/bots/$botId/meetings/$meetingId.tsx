import { createFileRoute } from "@tanstack/react-router";

import { MeetingScreen } from "@/components/meetings/meeting-screen";

export const Route = createFileRoute("/_auth/bots/$botId/meetings/$meetingId")({
  component: MeetingRoute,
});

function MeetingRoute() {
  const { botId, meetingId } = Route.useParams();
  return <MeetingScreen key={meetingId} botId={botId} id={meetingId} />;
}
