import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { NewGroup } from "@/components/group/new-group";

export const Route = createFileRoute("/_auth/groups/new")({
  // The Bots and people another conversation starts it with.
  validateSearch: z.object({
    bots: z.array(z.string()).optional().catch(undefined),
    people: z.array(z.string()).optional().catch(undefined),
  }),
  component: NewGroupRoute,
});

function NewGroupRoute() {
  const { bots, people } = Route.useSearch();
  return <NewGroup bots={bots ?? []} people={people ?? []} />;
}
