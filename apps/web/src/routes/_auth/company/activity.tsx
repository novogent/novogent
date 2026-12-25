import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";

import { BetweenBots } from "@/components/activity/between-bots";
import { Page } from "@/components/page";

export const Route = createFileRoute("/_auth/company/activity")({
  component: ActivityScreen,
});

/** What the Bots did lately, for looking back: what they asked each other. */
function ActivityScreen() {
  const { t } = useTranslation();
  return (
    <Page title={t("activity.title")} intro={t("activity.intro")} back={{ to: "/company" }}>
      <BetweenBots />
    </Page>
  );
}
