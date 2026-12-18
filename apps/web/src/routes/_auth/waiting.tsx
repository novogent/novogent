import { createFileRoute } from "@tanstack/react-router";

import { ForYouScreen } from "@/components/for-you/for-you";

export interface WaitingSearch {
  /** The item open beside the list, or as its own page on a phone: `decision:<id>`, `ask:…`. */
  open?: string;
}

export const Route = createFileRoute("/_auth/waiting")({
  validateSearch: (search: Record<string, unknown>): WaitingSearch => ({
    open:
      typeof search.open === "string" && search.open.length > 0 && search.open.length <= 600
        ? search.open
        : undefined,
  }),
  component: WaitingRoute,
});

function WaitingRoute() {
  const { open } = Route.useSearch();
  return <ForYouScreen open={open} />;
}
