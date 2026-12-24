import { Redirect, useLocalSearchParams } from "expo-router";

/** A week's scorecard lives on the Reports page; its own address opens that page on the week. */
export default function ScorecardRoute() {
  const { weekStart } = useLocalSearchParams<{ weekStart: string }>();
  return <Redirect href={`/company/reports?week=${encodeURIComponent(weekStart)}`} />;
}
