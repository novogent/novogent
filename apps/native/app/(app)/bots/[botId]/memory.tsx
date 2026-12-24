import { useLocalSearchParams } from "expo-router";

import { BotGate } from "@/components/bot-page/rights";
import { MemoryScreen } from "@/components/memory/memory-screen";

/** What a Bot remembers, for an owner. */
export default function MemoryRoute() {
  const { botId } = useLocalSearchParams<{ botId: string }>();
  return (
    <BotGate botId={botId} need="owner">
      <MemoryScreen key={botId} botId={botId} />
    </BotGate>
  );
}
