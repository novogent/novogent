import { createFileRoute } from "@tanstack/react-router";

import { RoomScreen } from "@/components/group/room-screen";

export const Route = createFileRoute("/_auth/groups/$groupId")({
  component: GroupRoute,
});

/** One group chat. Keyed by the group, so moving to another group starts it fresh. */
function GroupRoute() {
  const { groupId } = Route.useParams();
  return <RoomScreen key={groupId} groupId={groupId} />;
}
