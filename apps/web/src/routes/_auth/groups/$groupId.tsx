import { createFileRoute } from "@tanstack/react-router";

import { RoomScreen } from "@/components/group/room-screen";

export const Route = createFileRoute("/_auth/groups/$groupId")({
  // `at` is the message a notification opens the group at.
  validateSearch: (search: Record<string, unknown>): { view?: "notes"; at?: string } =>
    search.view === "notes"
      ? { view: "notes" }
      : typeof search.at === "string" && search.at.length <= 200
        ? { at: search.at }
        : {},
  component: GroupRoute,
});

/** One group chat. Keyed by the group, so moving to another group starts it fresh. */
function GroupRoute() {
  const { groupId } = Route.useParams();
  const { view = "messages", at } = Route.useSearch();
  return <RoomScreen key={groupId} groupId={groupId} view={view} {...(at ? { at } : {})} />;
}
