import { dateFormat } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";

import { useCompanyName } from "@/components/company/appearance";
import { CompanyAreaTiles, CompanyPages } from "@/components/company/areas";
import { HubCards } from "@/components/company/cards";
import { useCounts } from "@/components/company/headcount";
import { useHubBoard } from "@/components/company/blocked-card";
import { HubAside, HubGoals, HubGoing, HubNow, HubWaiting } from "@/components/company/hub";
import { CompanySummary, SpendCard } from "@/components/company/summary";
import { Page } from "@/components/page";
import { useWide } from "@/components/shell/browser";

export const Route = createFileRoute("/_auth/company/")({
  component: CompanyScreen,
});

/**
 * The Company section opens on the Hub (ADR-024). On a phone: the month at a glance, each company
 * screen with where it stands, then the cards Bots raised, what waits for the person (answered in
 * place), what the Bots do now and how the goals are going. In the wide frame, where the rail's For
 * you holds what waits: the month's spend and the goals beside where the Bots stand and what
 * happened lately, then the cards Bots raised and every company screen as a tile.
 */
function CompanyScreen() {
  const { t, i18n } = useTranslation();
  const wide = useWide();
  const board = useHubBoard();
  const name = useCompanyName();
  const headcount = useCounts();
  const counts = headcount && name ? t("company.named", { name, counts: headcount }) : headcount;
  const today = new Date();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const dated = counts
    ? t("company.dated", {
        counts,
        weekday: dateFormat(language, { weekday: "long" }).format(today),
        date: dateFormat(language, { day: "numeric", month: "long" }).format(today),
      })
    : undefined;

  if (wide)
    return (
      <Page title={t("company.title")} intro={dated} width="wide">
        <div className="flex flex-wrap items-stretch gap-3.5">
          <div className="flex min-w-0 flex-[999_1_35rem] flex-col gap-3.5">
            <SpendCard />
            <HubGoals />
          </div>
          <div className="flex min-w-0 flex-[1_1_22rem] flex-col">
            <HubAside board={board} />
          </div>
        </div>
        <HubCards hideWhenQuiet />
        <CompanyAreaTiles />
      </Page>
    );

  return (
    <Page title={t("company.title")} intro={counts ?? undefined}>
      <CompanySummary />
      <CompanyPages />
      <HubCards hideWhenQuiet />
      <HubWaiting board={board} hideWhenQuiet />
      <HubNow board={board} />
      <HubGoing />
    </Page>
  );
}
