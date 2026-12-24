import { useLocalSearchParams } from "expo-router";

import { ReportScreen, ReportsScreen } from "@/components/company/reports";
import { useRoomy } from "@/lib/device";

/** A report beside the Reports list where the screen has room, else on a page of its own. */
export default function ReportRoute() {
  const { reportId } = useLocalSearchParams<{ reportId: string }>();
  return useRoomy() ? (
    <ReportsScreen key={reportId} reportId={reportId} />
  ) : (
    <ReportScreen reportId={reportId} />
  );
}
