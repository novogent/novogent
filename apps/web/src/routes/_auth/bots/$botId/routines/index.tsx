import { createFileRoute } from "@tanstack/react-router";

import { BotRoutines } from "@/components/routines/bot-routines";

export const Route = createFileRoute("/_auth/bots/$botId/routines/")({
  // `?new=true` opens the new-routine sheet, so another page can send a person straight to it.
  validateSearch: (search: Record<string, unknown>): { new?: true } => ({
    new: search.new === true || search.new === "true" ? true : undefined,
  }),
  component: BotRoutinesRoute,
});

function BotRoutinesRoute() {
  const { botId } = Route.useParams();
  const search = Route.useSearch();
  return <BotRoutines botId={botId} adding={search.new === true} />;
}
