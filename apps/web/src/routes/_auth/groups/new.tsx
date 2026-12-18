import { createFileRoute } from "@tanstack/react-router";

import { NewGroup } from "@/components/group/new-group";

export const Route = createFileRoute("/_auth/groups/new")({
  component: NewGroup,
});
