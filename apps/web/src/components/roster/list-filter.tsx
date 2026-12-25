import { filterCounts, groupRosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { FilterPills } from "@novogent/ui/components/filter-pills";
import { cn } from "@novogent/ui/lib/utils";
import { useMemo } from "react";

import { useShell } from "@/components/shell/shell-context";

import type { Density } from "./row";

/**
 * All, Working and Waiting over the roster, each with its count: Working keeps the Bots and groups
 * at work, Waiting those waiting for the person. The phone says "Waiting for you", the sidebar
 * "Waiting".
 */
export function ListFilter({ density }: { density: Density }) {
  const { t } = useTranslation();
  const { roster, groups, listFilter, setListFilter } = useShell();
  const roomy = density === "roomy";
  const counts = useMemo(
    () =>
      filterCounts(
        roster.rows,
        [...groups.groups, ...groups.closed].map((group) =>
          groupRosterRow(group, groups.unread.has(group.id)),
        ),
      ),
    [roster.rows, groups.groups, groups.closed, groups.unread],
  );
  return (
    <FilterPills
      label={t("roster.filter.label")}
      value={listFilter}
      onChange={setListFilter}
      options={[
        { value: "all", label: t("roster.filter.all"), count: counts.all },
        {
          value: "working",
          label: t("roster.filter.working"),
          count: counts.working,
          dot: "success",
        },
        {
          value: "waiting",
          label: t(roomy ? "roster.filter.waitingForYou" : "roster.filter.waiting"),
          count: counts.waiting,
          dot: "warning",
        },
      ]}
      // Its own side padding holds the focus ring, so the row keeps to the width of the list.
      className={cn("mx-0 flex-none px-4", roomy ? "pb-3" : "pb-3.5")}
    />
  );
}
