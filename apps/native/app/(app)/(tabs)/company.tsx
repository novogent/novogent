import { useCompanyIntro, useCounts, useHubBoard } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Page } from "@novogent/ui-native/components/page";
import { View } from "react-native";

import { useCompanyName } from "@/components/company/appearance";
import { CompanyAreaTiles, CompanyPages } from "@/components/company/areas";
import { HubCards } from "@/components/company/cards";
import { HubAside, HubGoals, HubGoing, HubNow, HubWaiting } from "@/components/company/hub";
import { CompanySummary, SpendCard } from "@/components/company/summary";
import { useShell } from "@/components/shell/shell-context";
import { TAB_ROOM } from "@/components/shell/tab-bar";

/**
 * The company at a glance (ADR-024). On a phone: the month, each company page with where it stands,
 * then the cards Bots raised, what waits for the person (answered in place), what the Bots do now
 * and how the goals are going. On an iPad, whose menu holds what waits: the month's spend and the
 * goals beside where the Bots stand and what happened lately, then the cards and every page as a tile.
 */
export default function CompanyRoute() {
  const { t } = useTranslation();
  const { wide } = useShell();
  const board = useHubBoard();
  const intro = useCompanyIntro(useCompanyName(), useCounts(), wide);

  if (wide)
    return (
      <Page title={t("company.title")} intro={intro} full>
        <View className="flex-row flex-wrap gap-3.5">
          <View className="min-w-80 flex-1 gap-3.5">
            <SpendCard />
            <HubGoals />
          </View>
          <View className="min-w-80 flex-1">
            <HubAside board={board} />
          </View>
        </View>
        <HubCards hideWhenQuiet />
        <CompanyAreaTiles />
      </Page>
    );

  return (
    <Page title={t("company.title")} intro={intro} below={TAB_ROOM}>
      <CompanySummary />
      <CompanyPages />
      <HubCards hideWhenQuiet />
      <HubWaiting board={board} />
      <HubNow board={board} />
      <HubGoing />
    </Page>
  );
}
