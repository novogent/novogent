import { createFileRoute } from "@tanstack/react-router";

import { HandedOver } from "@/components/files/handed-over";

export const Route = createFileRoute("/_auth/files/handed-over")({
  component: HandedOver,
});
