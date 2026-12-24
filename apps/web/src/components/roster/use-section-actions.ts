import type { Section } from "@novogent/api/schemas/roster";
import { useSectionChanges } from "@novogent/core/queries";
import { useMemo } from "react";

import { keepFocusAfterMenu, useShell } from "@/components/shell/shell-context";

/** Section changes; naming one takes the keyboard from the menu that asked. */
export function useSectionActions() {
  const { roster, setNaming } = useShell();
  const changes = useSectionChanges(roster, setNaming);
  return useMemo(
    () => ({
      ...changes,
      startNew: (botIds?: string[]) => {
        keepFocusAfterMenu();
        changes.startNew(botIds);
      },
      startRename: (section: Section) => {
        keepFocusAfterMenu();
        changes.startRename(section);
      },
    }),
    [changes],
  );
}
