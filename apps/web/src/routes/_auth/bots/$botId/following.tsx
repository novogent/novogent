import { createFileRoute } from "@tanstack/react-router";

import { FollowingScreen } from "@/components/following/following-screen";

interface FollowingSearch {
  /** The matter that is open when the page shows, by its key. */
  matter?: string;
}

export const Route = createFileRoute("/_auth/bots/$botId/following")({
  validateSearch: (search: Record<string, unknown>): FollowingSearch => ({
    matter: typeof search.matter === "string" ? search.matter : undefined,
  }),
  component: FollowingRoute,
});

function FollowingRoute() {
  const { botId } = Route.useParams();
  const { matter } = Route.useSearch();
  return <FollowingScreen botId={botId} matter={matter} />;
}
