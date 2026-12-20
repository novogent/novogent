import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { useQuery } from "@tanstack/react-query";
import type { LinkProps } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { BackButton } from "@/components/back-button";
import { BotFace } from "@/components/bot-face";
import { Page } from "@/components/page";
import { orpc } from "@/utils/orpc";

/** The Bot a subpage belongs to: its name and hue, and whether it exists at all. */
export function useBotOf(botId: string) {
  const bots = useQuery(orpc.bots.list.queryOptions());
  const bot = bots.data?.find((candidate) => candidate.id === botId);
  return {
    name: bot?.name ?? botId,
    hue: hueForBot(bot ?? { id: botId }),
    missing: bots.isSuccess && !bot,
    others: (bots.data ?? []).filter((candidate) => candidate.id !== botId),
  };
}

/**
 * A page of one Bot (its connections, its passwords): the shared page frame under the Bot's hue, with Back
 * to the Bot's page unless `back` names another, or the Bot's offline face when it does not exist.
 */
export function BotSubpage({
  botId,
  title,
  intro,
  back,
  children,
}: {
  botId: string;
  title: string;
  intro: ReactNode;
  /** Where Back goes when the app opened this page first; the Bot's page unless given. */
  back?: LinkProps;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { missing } = useBotOf(botId);

  if (missing) {
    return (
      <div className="flex min-h-pane flex-col items-center justify-center gap-4 px-5 text-center">
        <h1 className="sr-only">{title}</h1>
        <BotFace botId={botId} size={64} state="offline" />
        <p className="text-title">{t("bots.notFound")}</p>
        <BackButton fallback={{ to: "/" }} />
      </div>
    );
  }

  return (
    <Page
      title={title}
      intro={intro}
      back={back ?? { to: "/bots/$botId/about", params: { botId } }}
    >
      {children}
    </Page>
  );
}
