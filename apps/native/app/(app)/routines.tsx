import { COMPANY_BOT_ID } from "@novogent/api/schemas/bot-id";
import { router, useLocalSearchParams } from "expo-router";

import { AllRoutines, type RoutinesSearch } from "@/components/routines/all-routines";

const ID = /^[\w.-]{1,80}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Every Bot's routines, on the view and with the routine its address names. */
export default function RoutinesRoute() {
  const { view, span, day, bot, routine } = useLocalSearchParams<Record<string, string>>();
  const search: RoutinesSearch = {
    ...(view === "calendar" || view === "runs" ? { view } : {}),
    ...(span === "day" || span === "week" || span === "month" ? { span } : {}),
    ...(day && DAY.test(day) ? { day } : {}),
    ...(bot && COMPANY_BOT_ID.test(bot) ? { bot } : {}),
    ...(routine && ID.test(routine) ? { routine } : {}),
  };
  return <AllRoutines search={search} onSearch={(next) => router.setParams({ ...next })} />;
}
