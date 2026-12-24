import { DecisionBrowseProvider, useDecisionBrowse } from "@novogent/core/queries";
import { Stack, useGlobalSearchParams } from "expo-router";

import { useWide } from "@/lib/device";

/** The list's search and filter live here, so they hold while a decision opens and closes. */
export default function DecisionsLayout() {
  const wide = useWide();
  const { decisionId } = useGlobalSearchParams<{ decisionId?: string }>();
  const browse = useDecisionBrowse({ enabled: wide || decisionId === undefined });
  return (
    <DecisionBrowseProvider value={browse}>
      <Stack screenOptions={{ headerShown: false }} />
    </DecisionBrowseProvider>
  );
}
