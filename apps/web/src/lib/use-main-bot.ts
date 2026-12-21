import { mainRosterRow } from "@novogent/core";

import { useShell } from "@/components/shell/shell-context";

/** Only the company roster identifies the main Bot. Each Hermes home has a default profile. */
export function useMainBot(): { id: string; name: string } | null {
  return mainRosterRow(useShell().roster.rows)?.bot ?? null;
}
