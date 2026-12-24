import { useKeptWords } from "@novogent/core/queries";
import { toast } from "sonner";

import { useBotNames } from "@/lib/use-bot-names";

export { useKeeperDraft } from "@novogent/core/queries";

/** Says which Bots a change did not reach, so the person knows to try again. */
export function useKeptNote() {
  const words = useKeptWords(useBotNames());
  return (failed: string[]) => {
    const kept = words(failed);
    if (kept) toast.warning(kept);
  };
}
