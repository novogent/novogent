import { createFileRoute } from "@tanstack/react-router";

import { ComputerPage } from "@/components/computer/computer-page";

type Search = { watch?: true };

export const Route = createFileRoute("/_auth/bots/$botId/computer")({
  // `?watch=true` opens the live view at once (the chat's computer card links here).
  validateSearch: (search: Record<string, unknown>): Search => ({
    watch: search.watch === true || search.watch === "true" ? true : undefined,
  }),
  component: ComputerScreen,
});

function ComputerScreen() {
  const { botId } = Route.useParams();
  const { watch } = Route.useSearch();
  return <ComputerPage botId={botId} watch={watch === true} />;
}
