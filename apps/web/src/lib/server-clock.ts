import { readerZone, zoneLabel } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import { orpc } from "@/utils/orpc";

/** The zone of the server's clock, which the company's weeks and months are counted on. */
export function useServerZone(): string {
  const clock = useQuery({
    ...orpc.settings.clock.queryOptions(),
    staleTime: Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });
  return clock.data?.zone ?? readerZone();
}

/** What a page counted by the server's days says to a reader on another clock; null on the same. */
export function useServerDaysNote(): string | null {
  const { t } = useTranslation();
  const zone = zoneLabel(useServerZone(), Date.now());
  return zone ? t("common.serverDays", { zone }) : null;
}
