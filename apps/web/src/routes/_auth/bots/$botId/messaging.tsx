import { platformIdSchema, type ChannelId } from "@novogent/api/schemas/messaging";
import { useBotMessaging } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useId } from "react";

import { RequestCard } from "@/components/access/request-card";
import { BotGate } from "@/components/bot-page/rights";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { ChannelList, PlatformList } from "@/components/messaging/channel-list";
import { Connected } from "@/components/messaging/connected";
import { GatewayNotice, RestartNotice } from "@/components/messaging/notices";
import { CHANNEL_NAMES, channelIssue } from "@/components/messaging/parts";
import { RequestsUnavailable } from "@/components/messaging/people";
import { PlatformScreen } from "@/components/messaging/platform";
import { TelegramScreen } from "@/components/messaging/telegram";
import { WhatsAppScreen } from "@/components/messaging/whatsapp";
import { useBotMachines } from "@/components/roster/machines";
import { ListSkeleton, LoadError, Notice } from "@/components/states";

/** `channel`: Telegram's or WhatsApp's guided setup; `platform`: another platform's settings. */
type Search = { channel?: ChannelId; platform?: string };

export const Route = createFileRoute("/_auth/bots/$botId/messaging")({
  validateSearch: (search: Record<string, unknown>): Search => {
    if (search.channel === "telegram" || search.channel === "whatsapp") {
      return { channel: search.channel };
    }
    const platform = platformIdSchema.safeParse(search.platform);
    return platform.success ? { platform: platform.data } : {};
  },
  component: MessagingRoute,
});

function MessagingRoute() {
  const { botId } = Route.useParams();
  const { t } = useTranslation();
  return (
    <BotGate botId={botId} need="manage" title={t("messaging.title")}>
      <MessagingScreen key={botId} botId={botId} />
    </BotGate>
  );
}

function MessagingScreen({ botId }: { botId: string }) {
  const { channel, platform: platformId } = Route.useSearch();
  const { t } = useTranslation();
  const { name, hue } = useBotOf(botId);
  const targetName = useBotMachines().get(botId)?.botName ?? name;
  const waitingTitle = useId();

  const page = useBotMessaging(botId);
  const { overview, canManage, setups, access, allowed } = page;

  const body = () => {
    if (overview.isPending) return <ListSkeleton rows={2} />;
    if (overview.isError) {
      return (
        <LoadError
          botId={botId}
          message={t(channelIssue(overview.error) ?? "messaging.loadError")}
          onRetry={() => void overview.refetch()}
        />
      );
    }
    const data = overview.data;
    const platform = data.platforms.find((one) => one.id === platformId);
    const notices = (
      <>
        <GatewayNotice botId={botId} name={name} overview={data} />
        <RestartNotice botId={botId} overview={data} />
        {page.peopleFailed ? (
          <Notice role="status">{t("messaging.people.loadError", { name: targetName })}</Notice>
        ) : null}
      </>
    );
    if (channel) {
      if (canManage && setups.failed)
        return (
          <LoadError
            botId={botId}
            message={t("messaging.setupUnavailable")}
            onRetry={setups.refresh}
          />
        );
      if (canManage && !setups.setups) return <ListSkeleton rows={2} />;
      const connected = (
        <Connected
          botId={botId}
          name={name}
          hue={hue}
          channelId={channel}
          overview={data}
          access={access}
          allowed={allowed}
          onTurnedOff={page.rereadPeople}
        />
      );
      const props = { bot: { id: botId, name, hue }, overview: data, setups, connected };
      return (
        <>
          {notices}
          {channel === "telegram" ? <TelegramScreen {...props} /> : <WhatsAppScreen {...props} />}
        </>
      );
    }
    if (platform) {
      return (
        <>
          {notices}
          <PlatformScreen
            key={platform.id}
            bot={{ id: botId, name, hue }}
            platform={platform}
            overview={data}
            canManage={canManage}
            access={access}
            allowed={allowed}
          />
        </>
      );
    }
    return (
      <>
        {notices}
        {canManage && setups.failed ? (
          <Notice role="status">{t("messaging.setupUnavailable")}</Notice>
        ) : null}
        <ChannelList botId={botId} name={name} overview={data} setups={setups.setups} />
        <PlatformList botId={botId} platforms={data.platforms} />
        {canManage && access.status === "unreachable" ? <RequestsUnavailable name={name} /> : null}
        {access.requests.length > 0 ? (
          <section aria-labelledby={waitingTitle} className="space-y-2">
            <h2 id={waitingTitle} className="px-4 text-footnote font-semibold text-ink-2">
              {t("messaging.people.waiting")}
            </h2>
            <ul className="space-y-2">
              {access.requests.map((request) => (
                <li key={`${request.platform}:${request.requestId}`}>
                  <RequestCard request={request} density="roomy" access={access} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </>
    );
  };

  return (
    <BotSubpage
      botId={botId}
      title={
        channel
          ? CHANNEL_NAMES[channel]
          : (overview.data?.platforms.find((one) => one.id === platformId)?.name ??
            t("messaging.title"))
      }
      intro={<p>{t("messaging.intro", { name: targetName })}</p>}
      back={channel || platformId ? { to: "/bots/$botId/messaging", params: { botId } } : undefined}
    >
      {body()}
    </BotSubpage>
  );
}
