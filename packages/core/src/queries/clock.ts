import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import { readerZone, zoneLabel } from "../index.ts";
import { useApi } from "./api.ts";

function useClock() {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.settings.clock.queryOptions(),
    staleTime: 5 * 60_000,
    meta: { ownErrorState: true },
  });
}

/** The zone of the server's clock, which budget months and backups are counted on. */
export const useServerZone = (): string => useClock().data?.zone ?? readerZone();

/**
 * The zone of the company's clock, which its weeks and new routines are on. The shell holds it, so
 * a form that opens on it finds it read.
 */
export const useCompanyZone = (): string => useClock().data?.company ?? readerZone();

/** What a page counted by the server's days says to a reader on another clock; null on the same. */
export function useServerDaysNote(): string | null {
  const { t } = useTranslation();
  const zone = zoneLabel(useServerZone(), Date.now());
  return zone ? t("common.serverDays", { zone }) : null;
}
