import { createFileRoute } from "@tanstack/react-router";

import { ReportsScreen } from "@/components/company/reports";

type Search = { week?: number };

export const Route = createFileRoute("/_auth/company/reports/")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const week = Number(search.week);
    return Number.isSafeInteger(week) && week > 0 ? { week } : {};
  },
  component: Reports,
});

/** The Reports page; wide, the newest report stands open beside the list. */
function Reports() {
  const { week } = Route.useSearch();
  return <ReportsScreen reportId={null} week={week} />;
}
