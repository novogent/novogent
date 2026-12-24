import { useAllBots } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { MainAction } from "@novogent/ui-native/components/button";
import { Page } from "@novogent/ui-native/components/page";
import { SearchField } from "@novogent/ui-native/components/search-field";
import { Text } from "@novogent/ui-native/components/text";
import { Plus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { useMoney } from "@/components/company/budget";
import { BotCard, CardGrid, CardSkeletons, NewBotCard } from "@/components/roster/all-bots/card";
import { BotFilters } from "@/components/roster/all-bots/filters";
import { BotSummary } from "@/components/roster/all-bots/summary";
import { RosterBody } from "@/components/roster/body";
import { useBotMachines } from "@/components/roster/machines";
import { useShell } from "@/components/shell/shell-context";
import { back, go } from "@/lib/go";

/**
 * Every Bot as a card with this month's spend, and a search by name, machine, role or section. On a
 * phone a card opens the Bot's page. On an iPad it chooses the Bot for the summary beside the cards,
 * and pills keep the Bots in one state or one section. The last card makes a new Bot.
 */
export default function AllBotsRoute() {
  const { t } = useTranslation();
  const { roster, layout, wide } = useShell();
  const money = useMoney();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const machines = useBotMachines();
  const {
    query,
    setQuery,
    matched,
    shelves,
    active,
    setFilter,
    shown,
    whole,
    none,
    sectionOf,
    company,
    spendOf,
  } = useAllBots({ roster, layout, machines, pills: wide });
  // The summary belongs to its card: it steps aside while a search or pill hides the card.
  const chosen = wide ? shown.find((row) => row.id === chosenId) : undefined;
  const some = roster.rows.length > 0;
  const spent = !company
    ? null
    : wide && company.rule
      ? t("bots.spentOf", {
          spent: money(company.spentCents),
          limit: money(company.rule.limitCents),
        })
      : t("bots.spent", { spent: money(company.spentCents) });
  return (
    <View testID="all-bots" className="flex-1 flex-row bg-bg">
      <View className="flex-1">
        <Page
          full
          title={t("bots.gallery")}
          intro={
            some
              ? [t("bots.count", { count: roster.rows.length }), spent].filter(Boolean).join(" · ")
              : undefined
          }
          onBack={() => back("/")}
          action={
            wide && roster.canMake ? (
              <MainAction testID="new-bot" icon={Plus} onPress={() => go("/bots/new")}>
                {t("bots.newBot")}
              </MainAction>
            ) : undefined
          }
          lead={
            some ? (
              <SearchField
                testID="bots-search"
                surface="ground"
                label={t("bots.search.label")}
                placeholder={t("bots.search.placeholder")}
                value={query}
                onChange={setQuery}
              />
            ) : undefined
          }
        >
          {roster.status === "loading" ? (
            <CardSkeletons />
          ) : !some ? (
            // Without a Bot it draws what went wrong, or how to make the first one.
            <RosterBody />
          ) : (
            <>
              {wide ? (
                <BotFilters rows={matched} sections={shelves} value={active} onChange={setFilter} />
              ) : null}
              {shown.length === 0 ? (
                <Text
                  size="footnote"
                  tone="ink-2"
                  accessibilityLiveRegion="polite"
                  className="px-4 py-8 text-center"
                >
                  {none}
                </Text>
              ) : (
                <CardGrid>
                  {shown.map((row) => (
                    <BotCard
                      key={row.id}
                      row={row}
                      machine={machines.get(row.id)}
                      now={roster.now}
                      spend={spendOf(row)}
                      selected={row.id === chosen?.id}
                      // Pressing the chosen card again puts the summary away.
                      onSelect={
                        wide ? () => setChosenId(row.id === chosen?.id ? null : row.id) : undefined
                      }
                    />
                  ))}
                  {whole && roster.canMake ? <NewBotCard /> : null}
                </CardGrid>
              )}
            </>
          )}
        </Page>
      </View>
      {chosen ? (
        <BotSummary
          key={chosen.id}
          row={chosen}
          machine={machines.get(chosen.id)}
          section={sectionOf(chosen)}
          now={roster.now}
          spend={spendOf(chosen)}
          companyCents={company?.spentCents ?? null}
          onClose={() => setChosenId(null)}
        />
      ) : null}
    </View>
  );
}
