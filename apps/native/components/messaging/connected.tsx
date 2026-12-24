import type { AllowedPerson, ChannelId, MessagingOverview } from "@novogent/api/schemas/messaging";
import { type AccessRequestsState, channelChat } from "@novogent/core";
import { useTurnOffChannel } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { Info } from "lucide-react-native";
import { View } from "react-native";

import { ChannelOwner } from "./channel-owner";
import { ChannelRules } from "./channel-rules";
import { InlineConfirm } from "./confirm";
import { CHANNEL_NAMES, CheckChannel, Heading, OpenLink, SetupHero, StatusPill } from "./parts";
import { People } from "./people";

/** A channel that is set up: how it stands, a check, who may write, and turning it off. */
export function Connected({
  botId,
  name,
  hue,
  channelId,
  overview,
  access,
  allowed,
  onTurnedOff,
}: {
  botId: string;
  name: string;
  hue: number;
  channelId: ChannelId;
  overview: MessagingOverview;
  access: AccessRequestsState;
  allowed: AllowedPerson[];
  onTurnedOff: () => void;
}) {
  const { t } = useTranslation();
  const turnOff = useTurnOffChannel({ botId, name, channel: channelId, onTurnedOff });
  const channel = overview.channels[channelId];
  const channelName = CHANNEL_NAMES[channelId];
  const ownNumber = channelId === "whatsapp" && channel.mode === "self";
  const open = channelChat(channelId, channel);
  const mayChange = overview.canManage && !channel.shared;

  return (
    <View className="gap-6 pt-2">
      <View className="gap-3">
        <SetupHero
          botId={botId}
          hue={hue}
          platform={channelId}
          state={channel.state === "problem" ? "offline" : "idle"}
        />
        <Heading title={t("messaging.onChannel", { name, channel: channelName })} />
        <StatusPill channel={channel} />
      </View>
      {channel.shared ? (
        <Notice icon={Info}>{t("messaging.shared", { channel: channelName })}</Notice>
      ) : null}
      <View className="gap-3">
        {open ? <OpenLink href={open.href}>{t(open.label)}</OpenLink> : null}
        <Text size="footnote" tone="ink-2" className="px-4 text-center">
          {channelId === "telegram"
            ? t("messaging.telegram.note", { name })
            : channel.mode === "self"
              ? t("messaging.whatsapp.noteSelf", { name })
              : t("messaging.whatsapp.noteSpare", { name })}
        </Text>
      </View>
      <CheckChannel botId={botId} channel={channelId} name={name} />
      {mayChange ? (
        <ChannelRules
          botId={botId}
          name={name}
          platform={channelId}
          rules={overview.rules[channelId]}
        />
      ) : null}
      {overview.canManage && !ownNumber ? (
        <People botId={botId} name={name} platform={channelId} access={access} allowed={allowed} />
      ) : null}
      {mayChange ? (
        <>
          <ChannelOwner
            botId={botId}
            name={name}
            platform={channelId}
            platformName={channelName}
            overview={overview}
            ownNumber={ownNumber}
          />
          <InlineConfirm
            trigger={(ask) => (
              <Button testID="channel-turn-off" variant="quietDanger" size="lg" onPress={ask}>
                {t("messaging.turnOff.action", { channel: channelName })}
              </Button>
            )}
            title={t("messaging.turnOff.title", { channel: channelName })}
            body={`${t(`messaging.turnOff.${channelId}`, { name })}\n\n${t("messaging.turnOff.restartNote")}`}
            confirm={t("messaging.turnOff.confirm")}
            working={t("messaging.turnOff.working")}
            failed={t("messaging.turnOff.failed", { channel: channelName })}
            onConfirm={turnOff}
          />
        </>
      ) : null}
    </View>
  );
}
