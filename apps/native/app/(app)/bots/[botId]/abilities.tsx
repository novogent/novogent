import { useLocalSearchParams } from "expo-router";

import { AbilitiesScreen } from "@/components/abilities/abilities-screen";
import { BotGate } from "@/components/bot-page/rights";

/** What a Bot can do; `?skill=` opens one piece of its know-how. */
export default function AbilitiesRoute() {
  const { botId, skill } = useLocalSearchParams<{ botId: string; skill?: string }>();
  const opened =
    typeof skill === "string" && skill.length > 0 && skill.length <= 200 ? skill : undefined;
  return (
    <BotGate botId={botId} need="manage">
      <AbilitiesScreen key={`${botId}/${opened ?? ""}`} botId={botId} skill={opened} />
    </BotGate>
  );
}
