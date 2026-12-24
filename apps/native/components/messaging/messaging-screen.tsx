import type { ChannelId } from "@novogent/api/schemas/messaging";
import { useBotMessaging } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { TriangleAlert } from "lucide-react-native";
import { View } from "react-native";

import { RequestCard } from "@/components/access/request-card";
import { BotFace } from "@/components/bot-face";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { useBotMachines } from "@/components/roster/machines";

import { ChannelList, PlatformList } from "./channel-list";
import { Connected } from "./connected";
import { GatewayNotice, RestartNotice } from "./notices";
import { CHANNEL_NAMES, channelIssue } from "./parts";
import { RequestsUnavailable } from "./people";
import { PlatformScreen } from "./platform";
import { TelegramScreen } from "./telegram";
import { WhatsAppScreen } from "./whatsapp";

/** The messaging apps a Bot answers in: the list, a guided setup, or one platform's settings. */
export function MessagingScreen({
  botId,
  channel,
  platform: platformId,
}: {
  botId: string;
  channel: ChannelId | undefined;
  platform: string | undefined;
}) {
  const { t } = useTranslation();
  const { name, hue } = useBotOf(botId);
  const targetName = useBotMachines().get(botId)?.botName ?? name;
  const page = useBotMessaging(botId);
  const { overview, canManage, setups, access, allowed } = page;
  const failed = (message: string, onRetry: () => void) => (
    <LoadError
      art={<BotFace botId={botId} size={48} state="offline" />}
      message={message}
      onRetry={onRetry}
    />
  );

  const body = () => {
    if (overview.isPending) return <ListSkeleton rows={2} />;
    if (overview.isError)
      return failed(
        t(channelIssue(overview.error) ?? "messaging.loadError"),
        () => void overview.refetch(),
      );
    const data = overview.data;
    const platform = data.platforms.find((one) => one.id === platformId);
    const notices = (
      <>
        <GatewayNotice botId={botId} name={name} overview={data} />
        <RestartNotice botId={botId} overview={data} />
        {page.peopleFailed ? (
          <Notice icon={TriangleAlert}>
            {t("messaging.people.loadError", { name: targetName })}
          </Notice>
        ) : null}
      </>
    );
    if (channel) {
      if (canManage && setups.failed)
        return failed(t("messaging.setupUnavailable"), setups.refresh);
      if (canManage && !setups.setups) return <ListSkeleton rows={2} />;
      const props = {
        bot: { id: botId, name, hue },
        overview: data,
        setups,
        connected: (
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
        ),
      };
      return (
        <>
          {notices}
          {channel === "telegram" ? <TelegramScreen {...props} /> : <WhatsAppScreen {...props} />}
        </>
      );
    }
    if (platform)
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
    return (
      <>
        {notices}
        {canManage && setups.failed ? (
          <Notice icon={TriangleAlert}>{t("messaging.setupUnavailable")}</Notice>
        ) : null}
        <ChannelList botId={botId} name={name} overview={data} setups={setups.setups} />
        <PlatformList botId={botId} platforms={data.platforms} />
        {canManage && access.status === "unreachable" ? <RequestsUnavailable name={name} /> : null}
        {access.requests.length > 0 ? (
          <View className="gap-2">
            <Text size="footnote" tone="ink-2" strong accessibilityRole="header" className="px-1">
              {t("messaging.people.waiting")}
            </Text>
            {access.requests.map((request) => (
              <RequestCard
                key={`${request.platform}:${request.requestId}`}
                request={request}
                density="roomy"
                access={access}
              />
            ))}
          </View>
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
      intro={t("messaging.intro", { name: targetName })}
      home={channel || platformId ? `/bots/${botId}/messaging` : undefined}
    >
      {body()}
    </BotSubpage>
  );
}
