import {
  type CompanyArea,
  type CompanyAreaPath,
  useCompanyAreas as useAreas,
  usePlanRow,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Icon } from "@novogent/ui-native/components/icon";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import type { LucideIcon } from "lucide-react-native";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useRosterWords } from "@/components/roster/words";
import { CountPill } from "@/components/shell/count";
import { PAGE_ICONS } from "@/components/shell/page-icons";
import { useShell } from "@/components/shell/shell-context";
import { go } from "@/lib/go";

import { useMainName } from "./company-plan";
import { useDecisionWords } from "./decisions";
import { useBotNames } from "./rule-change";
import { OpensDisc } from "./summary";

const ICONS: Record<CompanyAreaPath, LucideIcon> = {
  "/company/decisions": PAGE_ICONS.decisions,
  "/company/goals": PAGE_ICONS.goals,
  "/company/organization": PAGE_ICONS.organization,
  "/company/reports": PAGE_ICONS.reports,
  "/company/budget": PAGE_ICONS.budget,
  "/company/policy": PAGE_ICONS.policy,
  "/company/rules": PAGE_ICONS.rules,
  "/company/memory": PAGE_ICONS.memory,
  "/company/data": PAGE_ICONS.data,
  "/company/views": PAGE_ICONS.views,
  "/company/apps": PAGE_ICONS.apps,
  "/company/plan": PAGE_ICONS.plan,
  "/company/templates": PAGE_ICONS.templates,
};

function useCompanyAreas(): CompanyArea[] {
  const { roster } = useShell();
  const words = useDecisionWords();
  return useAreas({
    rows: roster.rows,
    botName: useBotNames(),
    decisionLine: (view) => [words.title(view), words.amount(view)].filter(Boolean).join(" · "),
    plan: usePlanRow(useMainName(), useRosterWords().time),
  });
}

/** The company's pages on a phone, each a row with one line of where it stands. */
export function CompanyPages() {
  const { t } = useTranslation();
  const areas = useCompanyAreas();
  return (
    <ListGroup title={t("company.hub.manage")}>
      {areas.map((area) => (
        <Row
          key={area.id}
          testID={area.id}
          leading={
            area.writer ? (
              <BotFace botId={area.writer.botId} hue={area.writer.hue} size={32} state="working" />
            ) : (
              <Tile icon={ICONS[area.to]} />
            )
          }
          title={area.title}
          subtitle={area.line}
          trailing={area.waiting ? <CountPill count={area.waiting.count} /> : null}
          opens
          onPress={() => go(area.to)}
        />
      ))}
    </ListGroup>
  );
}

/** Manage the company, on an iPad: every page as a tile of one shape with where it stands. */
export function CompanyAreaTiles() {
  const { t } = useTranslation();
  const areas = useCompanyAreas();
  return (
    <View testID="company-areas" className="gap-2">
      <Text size="title" accessibilityRole="header" className="px-1">
        {t("company.hub.manage")}
      </Text>
      <View className="flex-row flex-wrap gap-2.5">
        {areas.map((area) => {
          const line = area.wide ? area.wide.line : area.line;
          return (
            <View key={area.id} className="min-w-75 flex-1">
              <Pressable
                fill
                testID={area.id}
                accessibilityRole="link"
                accessibilityLabel={[area.title, line, area.waiting?.label]
                  .filter(Boolean)
                  .join(", ")}
                onPress={() => go(area.to)}
                className="min-h-19 flex-row items-center gap-3 rounded-3xl bg-elevated px-3.5 py-3 shadow-card"
              >
                {area.writer ? (
                  <BotFace
                    botId={area.writer.botId}
                    hue={area.writer.hue}
                    size={40}
                    state="working"
                  />
                ) : (
                  <View className="size-10 items-center justify-center rounded-lg bg-fill-1">
                    <Icon icon={ICONS[area.to]} size={20} />
                  </View>
                )}
                <View className="flex-1 gap-0.5">
                  <Text size="title" numberOfLines={2}>
                    {area.title}
                  </Text>
                  {line === undefined ? (
                    <View className="my-0.5 h-3.5 w-3/5 rounded-md bg-fill-2" />
                  ) : (
                    <Text size="footnote" tone="ink-2" numberOfLines={2}>
                      {line}
                    </Text>
                  )}
                </View>
                {area.waiting ? <CountPill count={area.waiting.count} /> : null}
                <OpensDisc />
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}
