import { createFileRoute } from "@tanstack/react-router";

import { RoomScreen } from "@/components/group/room-screen";

export const Route = createFileRoute("/_auth/groups/$groupId")({
  validateSearch: (search: Record<string, unknown>): { view?: "notes" } =>
    search.view === "notes" ? { view: "notes" } : {},
  component: GroupRoute,
});

/** One group chat. Keyed by the group, so moving to another group starts it fresh. */
function GroupRoute() {
  const { groupId } = Route.useParams();
  const { view = "messages" } = Route.useSearch();
  return <RoomScreen key={groupId} groupId={groupId} view={view} />;
}
