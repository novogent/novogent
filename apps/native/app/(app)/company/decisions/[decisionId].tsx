import { router, useLocalSearchParams } from "expo-router";

import { DecisionScreen } from "@/components/company/decisions-screens";

/** One decision of the company. */
export default function DecisionRoute() {
  const { decisionId } = useLocalSearchParams<{ decisionId: string }>();
  return (
    <DecisionScreen decisionId={decisionId} onOpen={(id) => router.setParams({ decisionId: id })} />
  );
}
