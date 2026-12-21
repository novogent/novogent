import { platformIdSchema, type ChannelId } from "@novogent/api/schemas/messaging";
import { overviewPollMs, useChannelSetups } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useId } from "react";

import { RequestCard } from "@/components/access/request-card";
import { useWaitingRequests } from "@/components/access/use-waiting-requests";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { ChannelList, PlatformList } from "@/components/messaging/channel-list";
import { Connected } from "@/components/messaging/connected";
import { GatewayNotice, RestartNotice } from "@/components/messaging/notices";
import { CHANNEL_NAMES } from "@/components/messaging/parts";
import { RequestsUnavailable } from "@/components/messaging/people";
import { PlatformScreen } from "@/components/messaging/platform";
import { TelegramScreen } from "@/components/messaging/telegram";
import { WhatsAppScreen } from "@/components/messaging/whatsapp";
import { ListSkeleton, LoadError } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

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
  component: MessagingScreen,
});

function MessagingScreen() {
  const { botId } = Route.useParams();
  const { channel, platform: platformId } = Route.useSearch();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { name, hue } = useBotOf(botId);
  const waitingTitle = useId();

  const overview = useQuery({
    ...orpc.messaging.overview.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
    refetchInterval: (query) => overviewPollMs(query.state.data),
  });
  const canManage = overview.data?.canManage === true;
  const reread = () => {
    void queryClient.invalidateQueries({ queryKey: orpc.messaging.overview.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.messaging.setups.key() });
  };
  const setups = useChannelSetups({ client, botId, enabled: canManage, onDone: reread });
  const waiting = useWaitingRequests(botId);
  const people = useQuery({
    ...orpc.messaging.people.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
    enabled: canManage,
  });
  const allowed = people.data?.allowed ?? [];
  // Someone let in joins the list of who can write.
  const access = {
    ...waiting,
    allow: async (request: Parameters<typeof waiting.allow>[0]) => {
      const result = await waiting.allow(request);
      void people.refetch();
      return result;
    },
  };

  const body = () => {
    if (overview.isPending) return <ListSkeleton rows={2} />;
    if (overview.isError) {
      return (
        <LoadError
          botId={botId}
          message={t("messaging.loadError")}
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
      </>
    );
    if (channel) {
      const connected = (
        <Connected
          botId={botId}
          name={name}
          hue={hue}
          channelId={channel}
          overview={data}
          access={access}
          allowed={allowed}
          onTurnedOff={() => void people.refetch()}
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
            bot={{ id: botId, name, hue }}
            platform={platform}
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
      intro={<p>{t("messaging.intro", { name })}</p>}
      back={channel || platformId ? { to: "/bots/$botId/messaging", params: { botId } } : undefined}
    >
      {body()}
    </BotSubpage>
  );
}
