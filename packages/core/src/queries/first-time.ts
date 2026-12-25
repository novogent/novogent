import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import { useApi } from "./api.ts";

/**
 * How often a Bot's work was accepted the first time this month, in one sentence with the cards
 * that came back; null while it is read, and while nobody has judged any of its work.
 */
export function useFirstTime(botId: string, enabled: boolean) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const { data } = useQuery({
    ...orpc.board.firstTime.queryOptions({ input: { botId } }),
    enabled,
    meta: { ownErrorState: true },
  });
  if (!enabled || !data || data.measured === 0) return null;
  const { accepted, measured, unchecked, returned } = data;
  const unseen = measured - accepted - returned.length;
  return {
    line: t("botPage.firstTime.line", { accepted, count: measured }),
    unchecked: unchecked > 0 ? t("botPage.firstTime.unchecked", { count: unchecked }) : null,
    returned,
    /** Cards that came back and that the reader may not open. */
    unseen: unseen > 0 ? t("botPage.firstTime.unseen", { count: unseen }) : null,
    any: measured > accepted,
  };
}
