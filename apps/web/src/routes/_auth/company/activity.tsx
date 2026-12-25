import type { WorkedDays } from "@novogent/api/schemas/worked";
import { useTranslation } from "@novogent/i18n";
import { Segmented } from "@novogent/ui/components/segmented";
import { createFileRoute } from "@tanstack/react-router";

import { BetweenBots } from "@/components/activity/between-bots";
import { WhoWorked } from "@/components/activity/who-worked";
import { Page } from "@/components/page";

interface ActivitySearch {
  /** `between` shows what Bots asked each other instead of who worked when. */
  view?: "between";
  /** How far back "Who worked when" goes; one day when left out. */
  days?: Exclude<WorkedDays, 1>;
}

export const Route = createFileRoute("/_auth/company/activity")({
  validateSearch: (search: Record<string, unknown>): ActivitySearch => ({
    view: search.view === "between" ? "between" : undefined,
    days: search.days === 7 ? 7 : undefined,
  }),
  component: ActivityScreen,
});

/** What the Bots did lately, for looking back: who worked when, and what they asked each other. */
function ActivityScreen() {
  const { t } = useTranslation();
  const { view = "worked", days = 1 } = Route.useSearch();
  const navigate = Route.useNavigate();
  const show = (next: ActivitySearch) =>
    void navigate({ search: (prev) => ({ ...prev, ...next }), replace: true });
  return (
    <Page
      title={t("activity.title")}
      intro={t("activity.intro")}
      back={{ to: "/company" }}
      width={view === "worked" ? "wide" : "column"}
    >
      <Segmented
        look="view"
        legend={t("activity.views")}
        value={view}
        options={(["worked", "between"] as const).map((value) => ({
          value,
          label: t(`activity.${value}.title`),
          name: t(`activity.${value}.title`),
        }))}
        onChange={(next) => show({ view: next === "between" ? next : undefined })}
        className="max-w-120"
      />
      {view === "between" ? (
        <BetweenBots />
      ) : (
        <WhoWorked days={days} onDays={(next) => show({ days: next === 7 ? next : undefined })} />
      )}
    </Page>
  );
}
