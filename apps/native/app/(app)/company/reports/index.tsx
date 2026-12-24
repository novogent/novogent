import { useLocalSearchParams } from "expo-router";

import { ReportsScreen } from "@/components/company/reports";

/** The Reports page; `?week=` opens the scorecard on the week that holds that moment. */
export default function ReportsRoute() {
  const { week } = useLocalSearchParams<{ week?: string }>();
  const at = Number(week);
  return (
    <ReportsScreen reportId={null} week={Number.isSafeInteger(at) && at > 0 ? at : undefined} />
  );
}
