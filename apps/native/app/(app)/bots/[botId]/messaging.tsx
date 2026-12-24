import { platformIdSchema } from "@novogent/api/schemas/messaging";
import { useLocalSearchParams } from "expo-router";

import { BotGate } from "@/components/bot-page/rights";
import { MessagingScreen } from "@/components/messaging/messaging-screen";

/** The apps a Bot answers in; `?channel=` opens Telegram's or WhatsApp's, `?platform=` another's. */
export default function MessagingRoute() {
  const { botId, channel, platform } = useLocalSearchParams<{
    botId: string;
    channel?: string;
    platform?: string;
  }>();
  const guided = channel === "telegram" || channel === "whatsapp" ? channel : undefined;
  return (
    <BotGate botId={botId} need="manage">
      <MessagingScreen
        key={botId}
        botId={botId}
        channel={guided}
        platform={guided ? undefined : platformIdSchema.safeParse(platform).data}
      />
    </BotGate>
  );
}
