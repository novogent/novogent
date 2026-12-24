import { router, useLocalSearchParams } from "expo-router";

import { BotRoutines } from "@/components/routines/bot-routines";

/** One Bot's routines; `?new=true` opens the sheet that sets one up. */
export default function BotRoutinesRoute() {
  const params = useLocalSearchParams<{ botId: string; new?: string }>();
  return (
    <BotRoutines
      key={params.botId}
      botId={params.botId}
      adding={params.new === "true"}
      onAdding={(adding) => router.setParams({ new: adding ? "true" : undefined })}
    />
  );
}
