import { createFileRoute } from "@tanstack/react-router";

import { ReadinessScreen } from "@/components/settings/readiness";

export const Route = createFileRoute("/_auth/settings/setup")({
  component: ReadinessScreen,
});
