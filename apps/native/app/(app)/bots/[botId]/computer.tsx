import { useLocalSearchParams } from "expo-router";

import { BotGate } from "@/components/bot-page/rights";
import { ComputerPage } from "@/components/computer/computer-page";

/** A Bot's computer. `?watch=true` opens the live view at once (the chat's computer card does). */
export default function ComputerRoute() {
  const { botId, watch } = useLocalSearchParams<{ botId: string; watch?: string }>();
  return (
    <BotGate botId={botId} need="message">
      <ComputerPage botId={botId} watch={watch === "true"} />
    </BotGate>
  );
}
