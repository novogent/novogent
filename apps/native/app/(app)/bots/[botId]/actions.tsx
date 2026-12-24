import { useLocalSearchParams } from "expo-router";

import { ActionsScreen } from "@/components/actions/actions-screen";
import { BotGate } from "@/components/bot-page/rights";

/** What a Bot did, for whoever may manage it. */
export default function ActionsRoute() {
  const { botId } = useLocalSearchParams<{ botId: string }>();
  return (
    <BotGate botId={botId} need="manage">
      <ActionsScreen botId={botId} />
    </BotGate>
  );
}
