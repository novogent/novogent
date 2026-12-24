import type { ChannelSetups, MessagingOverview, Platform } from "@novogent/api/schemas/messaging";
import { channelStatus, orderPlatforms } from "@novogent/core";
import { useChannelLine } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { ListGroup, Row, Tile } from "@novogent/ui-native/components/list";
import { View } from "react-native";

import { go, type Path } from "@/lib/go";

import { platformIcon } from "./glyph";
import { CHANNEL_NAMES, useMessagingWords } from "./parts";

/** Telegram and WhatsApp, each opening its own guided setup or status. */
export function ChannelList({
  botId,
  name,
  overview,
  setups,
}: {
  botId: string;
  name: string;
  overview: MessagingOverview;
  setups: ChannelSetups | null;
}) {
  const { t } = useTranslation();
  const line = useChannelLine(overview, setups);
  return (
    <ListGroup title={t("messaging.channels", { name })}>
      {(["telegram", "whatsapp"] as const).map((id) => (
        <PlatformRow
          key={id}
          id={id}
          to={`/bots/${botId}/messaging?channel=${id}`}
          title={CHANNEL_NAMES[id]}
          line={line(id)}
          on={channelStatus(overview.channels[id]).tone === "on"}
        />
      ))}
    </ListGroup>
  );
}

/** Every other platform Hermes offers the Bot; the ones in use first, then Hermes's order. */
export function PlatformList({ botId, platforms }: { botId: string; platforms: Platform[] }) {
  const { t } = useTranslation();
  const words = useMessagingWords();
  if (platforms.length === 0) return null;
  return (
    <ListGroup title={t("messaging.more")}>
      {orderPlatforms(platforms).map((platform) => (
        <PlatformRow
          key={platform.id}
          id={platform.id}
          to={`/bots/${botId}/messaging?platform=${encodeURIComponent(platform.id)}`}
          title={platform.name}
          line={words.channel(platform)}
          on={channelStatus(platform).tone === "on"}
        />
      ))}
    </ListGroup>
  );
}

function PlatformRow({
  id,
  to,
  title,
  line,
  on,
}: {
  id: string;
  to: Path;
  title: string;
  line: string;
  on: boolean;
}) {
  return (
    <Row
      testID={`channel-${id}`}
      leading={
        <View>
          <Tile icon={platformIcon(id)} />
          {on ? (
            <View className="absolute -end-0.5 -bottom-0.5 size-2.5 rounded-full border border-elevated bg-success" />
          ) : null}
        </View>
      }
      title={title}
      subtitle={line}
      opens
      onPress={() => go(to)}
    />
  );
}
