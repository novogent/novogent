import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useEffect, useState } from "react";

import { HermesRepairLink } from "@/components/settings/hermes-offline";
import { useShell } from "@/components/shell/shell-context";

import { RosterList } from "./list";
import { RosterMachines, useBotMachines } from "./machines";
import type { Density } from "./row";
import { RosterEmpty, RosterProblem, RosterSkeleton } from "./states";

/**
 * How long the rows wait for the first list of groups once the Bots are known. Group rows sit
 * among the Bot rows by activity, so rows painted first would jump when the groups arrive (about
 * 300 ms later on the phone profile); a slow first read of the groups delays the Bots no longer.
 */
const GROUPS_WAIT_MS = 1000;

/** True while the Bots' rows are ready but held for the groups, up to `GROUPS_WAIT_MS`. */
function useHeldForGroups(rowsReady: boolean, groupsKnown: boolean): boolean {
  const [gaveUp, setGaveUp] = useState(false);
  const held = rowsReady && !groupsKnown && !gaveUp;
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setGaveUp(true), GROUPS_WAIT_MS);
    return () => clearTimeout(timer);
  }, [held]);
  return held;
}

/**
 * The roster in whatever state it is in: bones while loading, what went wrong when nothing can be
 * shown, the last known rows with a notice when the connection dropped, otherwise the list.
 */
export function RosterBody({ density, faces = false }: { density: Density; faces?: boolean }) {
  const { t } = useTranslation();
  const { roster, groups } = useShell();
  const machines = useBotMachines();
  const problem =
    roster.status === "offline" || roster.status === "unreachable" ? roster.status : null;
  const held = useHeldForGroups(
    roster.status !== "loading" && roster.rows.length > 0,
    groups.status !== "loading",
  );

  // Folded to faces, the list has no room for bones or notices; opening it shows them.
  if (faces && (roster.status === "loading" || held || roster.rows.length === 0)) return null;
  if (roster.status === "loading" || held) return <RosterSkeleton density={density} />;
  if (roster.rows.length === 0) {
    return problem ? (
      <RosterProblem kind={problem} density={density} onRetry={roster.retry} />
    ) : (
      <RosterEmpty density={density} />
    );
  }
  return (
    <>
      {problem && !faces ? (
        <p
          role="status"
          className={cn(
            "flex items-center gap-2 text-ink-2",
            density === "roomy" ? "px-5 pb-3 text-footnote" : "px-4 pb-2 text-caption",
          )}
        >
          <span className="min-w-0 flex-1">
            {t(
              problem === "offline" ? "roster.state.offlineTitle" : "roster.state.unreachableTitle",
            )}
          </span>
          {problem === "unreachable" ? (
            <>
              <HermesRepairLink size="sm" className="-my-1" />
              <Button size="sm" onClick={roster.retry} className="-my-1">
                {t("common.retry")}
              </Button>
            </>
          ) : null}
        </p>
      ) : null}
      <RosterMachines value={machines}>
        <RosterList density={density} faces={faces} />
      </RosterMachines>
    </>
  );
}
