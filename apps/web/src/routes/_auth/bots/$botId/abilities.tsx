import { createFileRoute } from "@tanstack/react-router";

import { AbilitiesScreen } from "@/components/abilities/abilities-screen";

/** `?skill=<name>` opens one piece of know-how over the whole list. */
function validateSearch(search: Record<string, unknown>): { skill?: string } {
  const skill = search.skill;
  return {
    skill: typeof skill === "string" && skill.length > 0 && skill.length <= 200 ? skill : undefined,
  };
}

export const Route = createFileRoute("/_auth/bots/$botId/abilities")({
  validateSearch,
  component: AbilitiesRoute,
});

function AbilitiesRoute() {
  const { botId } = Route.useParams();
  const { skill } = Route.useSearch();
  return <AbilitiesScreen botId={botId} skill={skill} />;
}
