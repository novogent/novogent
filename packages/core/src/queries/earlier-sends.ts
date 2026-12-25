import type { Routine } from "@novogent/api/schemas/routines";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import { useApi } from "./api.ts";

/**
 * Says before work is tried again that messages may have gone out already, at least as many as
 * Novogent saw; null when it saw none.
 */
export function useSentLine(): (sends: number) => string | null {
  const { t } = useTranslation();
  return (sends) => (sends > 0 ? t("board.maybeSent", { count: sends }) : null);
}

/** The same line for a routine whose last run failed. */
export function useRoutineSentLine(
  routine: Pick<Routine, "id" | "botId" | "failing">,
): string | null {
  const { orpc } = useApi();
  const line = useSentLine();
  const failed = routine.failing?.kind === "run";
  const sent = useQuery({
    ...orpc.routines.sentBefore.queryOptions({
      input: { botId: routine.botId, routineId: routine.id },
    }),
    enabled: failed,
    meta: { ownErrorState: true },
  });
  return failed && sent.data ? line(sent.data.sends) : null;
}
