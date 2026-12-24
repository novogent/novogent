import type { CompanySummary } from "@novogent/api/schemas/plans";
import {
  useAccessStatus,
  useCompanyTemplate,
  useTemplateCatalog,
  useTemplateTeam,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { MainAction } from "@novogent/ui-native/components/button";
import { Page } from "@novogent/ui-native/components/page";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { EmptyState, ListSkeleton, Loaded, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowUpRight } from "lucide-react-native";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import {
  PlanFigures,
  PlanParts,
  PlanPlate,
  useMainBot,
  useMainName,
} from "@/components/company/company-plan";
import { RowChevron } from "@/components/company/decisions";
import { useRoomy } from "@/lib/device";
import { back, go } from "@/lib/go";

/** How many faces of the starting team a card shows. */
const FACES = 5;

/**
 * The ready-made companies: who each fits, its team, goals and rules, read before anything is made.
 * Its one action writes to the main Bot, who asks what it needs and adapts it into the company's
 * plan. An iPad with room shows the list beside the open one; a phone opens it as a page.
 */
export default function TemplatesRoute() {
  const { t } = useTranslation();
  const split = useRoomy();
  const { template } = useLocalSearchParams<{ template?: string }>();
  const bot = useMainName();
  const catalog = useTemplateCatalog();
  const companies = catalog.data?.companies ?? [];
  const named = companies.find(({ id }) => id === template);
  const open = split ? (named ?? companies[0]) : named;

  if (!split && open)
    return (
      <Page title={open.title} intro={open.promise} onBack={() => back("/company/templates")}>
        <Detail company={open} bot={bot} />
      </Page>
    );

  return (
    <Page
      title={t("plan.templates.title")}
      intro={t("plan.templates.intro", { bot })}
      onBack={() => back("/company")}
      full={split}
    >
      <Loaded query={catalog} failed={t("plan.templates.loadError")}>
        {() =>
          companies.length === 0 ? (
            <EmptyState title={t("plan.templates.empty")} />
          ) : split && open ? (
            <View className="flex-row items-start gap-5">
              <View className="w-80">
                <CompanyList companies={companies} current={open.id} />
              </View>
              <View className="flex-1 gap-4">
                <View className="px-1">
                  <Text size="title" accessibilityRole="header">
                    {open.title}
                  </Text>
                  <Text size="subhead" tone="ink-2">
                    {open.promise}
                  </Text>
                </View>
                <Detail key={open.id} company={open} bot={bot} />
              </View>
            </View>
          ) : (
            <CompanyList companies={companies} current={null} />
          )
        }
      </Loaded>
    </Page>
  );
}

/** The ready-made companies as cards, each with the faces it starts with. */
function CompanyList({
  companies,
  current,
}: {
  companies: readonly CompanySummary[];
  /** The open one where the list stands beside it. */
  current: string | null;
}) {
  const main = useMainBot();
  const teamOf = useTemplateTeam();
  const show = (id: string) => {
    if (current !== null) router.setParams({ template: id });
    else go(`/company/templates?template=${encodeURIComponent(id)}`);
  };
  return (
    <View className="gap-2.5">
      {companies.map((company) => {
        const { id, title, promise } = company;
        const { team, line } = teamOf(company);
        const faces = team.slice(0, main ? FACES - 1 : FACES);
        return (
          <Pressable
            key={id}
            testID={`template-${id}`}
            accessibilityLabel={[title, promise, line].join(", ")}
            accessibilityState={{ selected: current === id }}
            onPress={() => show(id)}
            className={`gap-3 rounded-3xl border-2 bg-elevated p-4 shadow-card ${current === id ? "border-accent" : "border-transparent"}`}
          >
            <View className="flex-row items-center gap-3">
              <View className="flex-1 flex-row">
                {main ? <BotFace botId={main.id} size={36} /> : null}
                {faces.map((bot, index) => (
                  <View key={bot.id} className={main || index > 0 ? "-ms-1.5" : ""}>
                    <BotFace
                      botId={bot.id}
                      hue={bot.hue}
                      size={36}
                      look={{ ...bot.look, color: null }}
                    />
                  </View>
                ))}
              </View>
              {current === null ? <RowChevron /> : null}
            </View>
            <View>
              <Text size="title">{title}</Text>
              <Text size="footnote" tone="ink-2">
                {promise}
              </Text>
            </View>
            <Text size="footnote" tone="ink-2">
              {line}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One ready-made company: whom it fits and what it costs, the action, then its parts. */
function Detail({ company, bot }: { company: CompanySummary; bot: string }) {
  const { t } = useTranslation();
  const main = useMainBot();
  const access = useAccessStatus();
  const view = useCompanyTemplate(company.id);
  if (view.isError)
    return (
      <LoadError message={t("plan.templates.loadError")} onRetry={() => void view.refetch()} />
    );
  if (!view.data) return <ListSkeleton rows={5} />;
  const request = t("plan.templates.request", { title: company.title, id: company.id });
  return (
    <View testID={`template-detail-${company.id}`} className="gap-6">
      <PlanPlate>
        <View className="gap-1">
          <Text size="footnote" tone="ink-2" accessibilityRole="header">
            {t("plan.templates.fits")}
          </Text>
          <Text>{company.fits}</Text>
        </View>
        <PlanFigures view={view.data} />
        <View className="items-start gap-3">
          {access.owner && main ? (
            <MainAction
              testID="use-template"
              icon={ArrowUpRight}
              onPress={() => go(`/bots/${main.id}?text=${encodeURIComponent(request)}`)}
            >
              {t("plan.templates.use", { bot })}
            </MainAction>
          ) : null}
          <Text size="footnote" tone="ink-2">
            {access.data && !access.owner
              ? t("plan.templates.ownerOnly")
              : t("plan.templates.useNote", { bot })}
          </Text>
        </View>
      </PlanPlate>
      <PlanParts view={view.data} beside={false} />
    </View>
  );
}
