import type { ReadinessItem, ReadinessItemId } from "@novogent/api/schemas/setup";
import {
  firstInput,
  READINESS_GROUPS,
  type ReadinessGroup,
  readinessGroups,
  readinessPlace,
  type ReadinessPlace,
} from "@novogent/core";
import { useAccessStatus, useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { MainAction } from "@novogent/ui-native/components/button";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { useQuery } from "@tanstack/react-query";
import {
  Archive,
  Bell,
  Bot,
  Building2,
  CircleCheck,
  Globe,
  Lightbulb,
  type LucideIcon,
  MessageCircle,
  Mic,
  Monitor,
  Send,
  Server,
  Sparkles,
  Wrench,
} from "lucide-react-native";

import { go, type Path } from "@/lib/go";

import { StatusDot, type StatusTone } from "./frame";
import { OnboardingProgress } from "./onboarding-progress";
import { SettingsPage } from "./settings-page";

const ICONS: Record<ReadinessItemId, LucideIcon> = {
  mainModel: Sparkles,
  botModels: Bot,
  tools: Wrench,
  memory: Lightbulb,
  remoteAccess: Globe,
  backups: Archive,
  phone: Bell,
  company: Building2,
  hermes: Server,
  messaging: MessageCircle,
  voice: Mic,
  computer: Monitor,
};

const TONES: Record<ReadinessItem["state"], StatusTone | null> = {
  ready: "success",
  missing: "danger",
  attention: "warning",
  unknown: "quiet",
  unsupported: null,
};

const pathOf = (place: ReadinessPlace): Path =>
  "params" in place
    ? (place.to.replace("$botId", place.params.botId) as Path)
    : (place.to satisfies Path);

/**
 * Settings' Setup: every capability of the installation in four groups, what is still to do first,
 * each row opening the page that sets it up, and one action asking the main Bot to finish setup.
 */
export function ReadinessScreen() {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const { owner } = useAccessStatus();
  const readiness = useQuery({
    ...orpc.setup.readiness.queryOptions(),
    meta: { ownErrorState: true },
  });
  const main = readiness.data?.main ?? null;
  const mainName = main?.name ?? t("settings.mainBot.fallback");
  const groups = readiness.data ? readinessGroups(readiness.data.items) : null;
  return (
    <SettingsPage
      title={t("settings.sections.setup")}
      intro={owner ? t("readiness.intro", { main: mainName }) : t("readiness.introMember")}
      aside={
        owner && main && groups && groups.todo.length > 0 ? (
          <MainAction
            testID="readiness-ask"
            icon={Send}
            onPress={() => go(`/bots/${main.id}?text=${encodeURIComponent(t("readiness.draft"))}`)}
          >
            {t("readiness.ask", { main: main.name })}
          </MainAction>
        ) : null
      }
    >
      {readiness.isPending ? (
        <ListSkeleton rows={6} />
      ) : !groups ? (
        <LoadError message={t("readiness.failed")} onRetry={() => void readiness.refetch()} />
      ) : (
        <>
          {owner && main ? <OnboardingProgress main={main} /> : null}
          {groups.todo.length === 0 ? (
            <Notice icon={CircleCheck}>{t("readiness.allSet")}</Notice>
          ) : null}
          {READINESS_GROUPS.map((group) =>
            groups[group].length > 0 ? (
              <ReadinessGroupList
                key={group}
                group={group}
                items={groups[group]}
                main={main?.id ?? null}
                mainName={mainName}
                owner={owner}
              />
            ) : null,
          )}
        </>
      )}
    </SettingsPage>
  );
}

function ReadinessGroupList({
  group,
  items,
  main,
  mainName,
  owner,
}: {
  group: ReadinessGroup;
  items: readonly ReadinessItem[];
  main: string | null;
  mainName: string;
  owner: boolean;
}) {
  const { t, i18n } = useTranslation();
  const names = new Intl.ListFormat(i18n.language, { type: "conjunction" });
  return (
    <ListGroup title={t(`readiness.groups.${group}`)}>
      {items.map((item) => {
        const input = firstInput(item);
        const tone = group === "optional" ? null : TONES[item.state];
        const place = readinessPlace(item, main, owner);
        return (
          <Row
            key={item.id}
            testID={`readiness-${item.id}`}
            leading={<Tile icon={ICONS[item.id]} />}
            title={t(`readiness.items.${item.id}`)}
            subtitle={t(`readiness.lines.${item.reason}`, {
              count: item.count,
              names: names.format(item.bots.map((bot) => bot.name)),
              main: mainName,
            })}
            detail={
              group === "todo"
                ? input
                  ? t(`readiness.inputs.${input}`, { main: mainName })
                  : t(`readiness.states.${item.state}`)
                : undefined
            }
            trailing={tone ? <StatusDot tone={tone} /> : undefined}
            opens={place !== null}
            onPress={place ? () => go(pathOf(place)) : undefined}
          />
        );
      })}
    </ListGroup>
  );
}
