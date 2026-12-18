import { createFileRoute, redirect } from "@tanstack/react-router";

/** A week's scorecard lives on the Reports page; its own address opens that page on the week. */
export const Route = createFileRoute("/_auth/company/reports/scorecard/$weekStart")({
  beforeLoad: ({ params }) => {
    const week = Number(params.weekStart);
    throw redirect({
      to: "/company/reports",
      search: Number.isSafeInteger(week) && week > 0 ? { week } : {},
      replace: true,
    });
  },
});
