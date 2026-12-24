import type { Section } from "@novogent/api/schemas/roster";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMemo } from "react";

import type { RosterState } from "../react/use-roster.ts";
import { useApi } from "./api.ts";

/** A section being named in place: a new one, with the Bots to file on it, or a rename. */
export type Naming =
  | { mode: "new"; botIds: string[] }
  | { mode: "rename"; id: string; name: string };

/** Section changes with their outcome said: a failure as a notice, a deletion with its undo. */
export function useSectionChanges(roster: RosterState, setNaming: (naming: Naming | null) => void) {
  const { t } = useTranslation();
  const { tell } = useApi();
  return useMemo(() => {
    const fail = (error: unknown) => {
      const missing = error instanceof ORPCError && error.code === "NOT_IMPLEMENTED";
      tell({ tone: "error", text: t(missing ? "sections.unavailable" : "sections.failed") });
    };
    return {
      file: (botIds: string[], sectionId: string | null) =>
        roster.fileBots(botIds, sectionId).catch(fail),
      create: async (name: string, botIds: string[]) => {
        await roster.createSection(name, botIds).catch(fail);
      },
      rename: (id: string, name: string) => roster.renameSection(id, name).catch(fail),
      /** Deletes without asking: what was in it goes back to the top, and the notice undoes it. */
      remove: async (section: Section) => {
        try {
          const undo = await roster.removeSection(section.id);
          tell({
            text: t("sections.deleted", { name: section.name }),
            action: { label: t("sections.undo"), onPress: () => void undo().catch(fail) },
          });
        } catch (error) {
          fail(error);
        }
      },
      /** Opens the name field for a new section. */
      startNew: (botIds: string[] = []) => setNaming({ mode: "new", botIds }),
      startRename: (section: Section) =>
        setNaming({ mode: "rename", id: section.id, name: section.name }),
    };
  }, [roster, setNaming, t, tell]);
}
