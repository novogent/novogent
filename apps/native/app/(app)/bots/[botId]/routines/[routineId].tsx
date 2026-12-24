import { useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { BotRoutines } from "@/components/routines/bot-routines";
import { RoutineDetail } from "@/components/routines/routine-detail";
import { useRoomy } from "@/lib/device";

/** One routine: beside its Bot's others where the screen has room, else on a page of its own. */
export default function RoutineRoute() {
  const { botId, routineId } = useLocalSearchParams<{ botId: string; routineId: string }>();
  const [adding, setAdding] = useState(false);
  return useRoomy() ? (
    <BotRoutines botId={botId} routineId={routineId} adding={adding} onAdding={setAdding} />
  ) : (
    <RoutineDetail botId={botId} routineId={routineId} />
  );
}
