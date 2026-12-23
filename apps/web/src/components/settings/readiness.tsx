import type { ReadinessItem, ReadinessItemId } from "@novogent/api/schemas/setup";
import { READINESS_GROUPS, firstInput, readinessGroups, type ReadinessGroup } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { mainActionClass, MainActionIcon } from "@novogent/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Archive,
  Bell,
  Bot,
  Building2,
  Globe,
  Lightbulb,
  MessageCircle,
  Mic,
  Monitor,
  Send,
  Server,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { ReactNode } from "react";

import { StatusDot } from "@/components/settings/frame";
import { LinkRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { SettingsPage } from "@/components/settings/settings-page";
import { OnboardingProgress } from "@/components/settings/onboarding-progress";
import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { orpc } from "@/utils/orpc";

const ICONS: Record<ReadinessItemId, ReactNode> = {
  mainModel: <Sparkles />,
  botModels: <Bot />,
  tools: <Wrench />,
  memory: <Lightbulb />,
  remoteAccess: <Globe />,
  backups: <Archive />,
  phone: <Bell />,
  company: <Building2 />,
  hermes: <Server />,
  messaging: <MessageCircle />,
  voice: <Mic />,
  computer: <Monitor />,
};

const TONES: Record<ReadinessItem["state"], string | null> = {
  ready: "bg-success",
  missing: "bg-danger",
  attention: "bg-warning",
  unknown: "bg-ink-3",
  unsupported: null,
};

/** Pages only an owner opens; a member reads these items without a way in. */
const OWNERS_PAGES = new Set<ReadinessItemId>(["remoteAccess", "backups"]);

type Place =
  | {
      to:
        | "/settings/models"
        | "/settings/memory"
        | "/settings/remote-access"
        | "/settings/backups"
        | "/settings/notifications"
        | "/settings/server"
        | "/company";
    }
  | {
      to:
        | "/bots/$botId/about"
        | "/bots/$botId/abilities"
        | "/bots/$botId/messaging"
        | "/bots/$botId/computer";
      params: { botId: string };
    };

/** The page where an item is set up by hand: the first Bot it names, or the main Bot's. */
function placeOf(item: ReadinessItem, main: string | null): Place | null {
  const bot = item.bots[0]?.id ?? main;
  const onBot = (
    to:
      | "/bots/$botId/about"
      | "/bots/$botId/abilities"
      | "/bots/$botId/messaging"
      | "/bots/$botId/computer",
  ): Place | null => (bot ? { to, params: { botId: bot } } : null);
  switch (item.id) {
    case "mainModel":
    case "voice":
      return { to: "/settings/models" };
    case "botModels":
      return item.bots[0] ? onBot("/bots/$botId/about") : { to: "/settings/models" };
    case "tools":
      return onBot("/bots/$botId/abilities");
    case "memory":
      return { to: "/settings/memory" };
    case "remoteAccess":
      return { to: "/settings/remote-access" };
    case "backups":
      return { to: "/settings/backups" };
    case "phone":
      return { to: "/settings/notifications" };
    case "company":
      return { to: "/company" };
    case "hermes":
      return { to: "/settings/server" };
    case "messaging":
      return onBot("/bots/$botId/messaging");
    case "computer":
      return item.state === "unsupported" ? null : onBot("/bots/$botId/computer");
  }
}

/**
 * Settings' Setup: every capability of the installation in four groups, what is still to do first,
 * each row opening the page that sets it up, and one action asking the main Bot to finish setup.
 */
export function ReadinessScreen() {
  const { t } = useTranslation();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const readiness = useQuery({
    ...orpc.setup.readiness.queryOptions(),
    meta: { ownErrorState: true },
  });
  const main = readiness.data?.main ?? null;
  const mainName = main?.name ?? t("settings.mainBot.fallback");
  const groups = readiness.data ? readinessGroups(readiness.data.items) : null;
  const ask =
    owner && main && groups && groups.todo.length > 0 ? (
      <Link
        id="readiness-ask"
        to="/bots/$botId"
        params={{ botId: main.id }}
        search={{ text: t("readiness.draft") }}
        className={mainActionClass}
      >
        {t("readiness.ask", { main: main.name })}
        <MainActionIcon>
          <Send />
        </MainActionIcon>
      </Link>
    ) : null;

  return (
    <SettingsPage
      title={t("settings.sections.setup")}
      intro={owner ? t("readiness.intro", { main: mainName }) : t("readiness.introMember")}
      aside={ask}
    >
      {readiness.isPending ? (
        <ListSkeleton rows={6} />
      ) : readiness.isError ? (
        <LoadError message={t("readiness.failed")} onRetry={() => void readiness.refetch()} />
      ) : groups ? (
        <div id="readiness-list" className="space-y-8">
          {owner && main ? <OnboardingProgress main={main} /> : null}
          {groups.todo.length === 0 ? <Notice>{t("readiness.allSet")}</Notice> : null}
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
        </div>
      ) : null}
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
        const content = {
          id: `readiness-${item.id}`,
          icon: <Tile>{ICONS[item.id]}</Tile>,
          title: t(`readiness.items.${item.id}`),
          subtitle: t(`readiness.lines.${item.reason}`, {
            count: item.count,
            names: names.format(item.bots.map((bot) => bot.name)),
            main: mainName,
          }),
          wrap: true,
          detail:
            group === "todo"
              ? input
                ? t(`readiness.inputs.${input}`, { main: mainName })
                : t(`readiness.states.${item.state}`)
              : null,
          trailing: tone ? (
            <>
              <StatusDot tone={tone} />
              {group === "todo" ? null : (
                <span className="sr-only">{t(`readiness.states.${item.state}`)}</span>
              )}
            </>
          ) : null,
        };
        const place = owner || !OWNERS_PAGES.has(item.id) ? placeOf(item, main) : null;
        return place ? (
          <LinkRow key={item.id} {...place} {...content} />
        ) : (
          <Row key={item.id} {...content} />
        );
      })}
    </ListGroup>
  );
}
