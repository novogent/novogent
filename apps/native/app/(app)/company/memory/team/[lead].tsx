import { useLocalSearchParams } from "expo-router";

import { TeamMemoryScreen } from "@/components/memory/company-memory";

/** What every Bot in one team knows, by the lead's member key. */
export default function TeamMemoryRoute() {
  const { lead } = useLocalSearchParams<{ lead: string }>();
  return <TeamMemoryScreen key={lead} lead={lead} />;
}
