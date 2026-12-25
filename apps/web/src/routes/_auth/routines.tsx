import { COMPANY_BOT_ID } from "@novogent/api/schemas/bot-id";
import type { CalendarSpan } from "@novogent/core";
import { createFileRoute } from "@tanstack/react-router";

import { WorkSection } from "@/components/board/work-switch";
import { AllRoutines } from "@/components/routines/all-routines";

const isSpan = (value: unknown): value is CalendarSpan =>
  value === "day" || value === "week" || value === "month";

export interface RoutinesSearch {
  /**
   * `calendar` shows the routines on a calendar, `runs` every routine's runs and `ready` the ready
   * jobs, instead of the list.
   */
  view?: "calendar" | "runs" | "ready";
  span?: CalendarSpan;
  /** The day the calendar is around, `YYYY-MM-DD`. */
  day?: string;
  /** The routine open beside the list where the window has room: its Bot and its id. */
  bot?: string;
  routine?: string;
}

const isView = (value: unknown): value is NonNullable<RoutinesSearch["view"]> =>
  value === "calendar" || value === "runs" || value === "ready";
const ID = /^[\w.-]{1,80}$/;
const idOf = (value: unknown) => (typeof value === "string" && ID.test(value) ? value : undefined);

export const Route = createFileRoute("/_auth/routines")({
  validateSearch: (search: Record<string, unknown>): RoutinesSearch => ({
    view: isView(search.view) ? search.view : undefined,
    span: isSpan(search.span) ? search.span : undefined,
    day:
      typeof search.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(search.day)
        ? search.day
        : undefined,
    bot: typeof search.bot === "string" && COMPANY_BOT_ID.test(search.bot) ? search.bot : undefined,
    routine: idOf(search.routine),
  }),
  component: AllRoutinesRoute,
});

function AllRoutinesRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <WorkSection>
      <AllRoutines
        search={search}
        onSearch={(next) =>
          void navigate({ search: (prev) => ({ ...prev, ...next }), replace: true })
        }
      />
    </WorkSection>
  );
}
