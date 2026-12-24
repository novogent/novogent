import { useApi, useKeptWords } from "@novogent/core/queries";

import { useBotNames } from "@/components/company/rule-change";

export { useKeeperDraft } from "@novogent/core/queries";

/** Says which Bots a change did not reach, so the person knows to try again. */
export function useKeptNote() {
  const { tell } = useApi();
  const words = useKeptWords(useBotNames());
  return (failed: string[]) => {
    const kept = words(failed);
    if (kept) tell({ tone: "error", text: kept });
  };
}
