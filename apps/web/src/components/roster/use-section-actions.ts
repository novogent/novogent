import type { Section } from "@novogent/api/schemas/roster";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMemo } from "react";
import { toast } from "sonner";

import { keepFocusAfterMenu, useShell } from "@/components/shell/shell-context";

/** Section changes with their outcome said: a failure as a toast, a deletion with its undo. */
export function useSectionActions() {
  const { roster, setNaming } = useShell();
  const { t } = useTranslation();
  return useMemo(() => {
    const fail = (error: unknown) => {
      toast.error(
        t(
          error instanceof ORPCError && error.code === "NOT_IMPLEMENTED"
            ? "sections.unavailable"
            : "sections.failed",
        ),
      );
    };
    return {
      file: (botIds: string[], sectionId: string | null) =>
        roster.fileBots(botIds, sectionId).catch(fail),
      create: async (name: string, botIds: string[]) => {
        await roster.createSection(name, botIds).catch(fail);
      },
      rename: (id: string, name: string) => roster.renameSection(id, name).catch(fail),
      /** Deletes without asking: what was in it goes back to the top, and the toast undoes it. */
      remove: async (section: Section) => {
        try {
          const undo = await roster.removeSection(section.id);
          toast(t("sections.deleted", { name: section.name }), {
            action: { label: t("sections.undo"), onClick: () => void undo().catch(fail) },
          });
        } catch (error) {
          fail(error);
        }
      },
      /** Opens the name field for a new section; it takes the keyboard from the menu that asked. */
      startNew: (botIds: string[] = []) => {
        keepFocusAfterMenu();
        setNaming({ mode: "new", botIds });
      },
      startRename: (section: Section) => {
        keepFocusAfterMenu();
        setNaming({ mode: "rename", id: section.id, name: section.name });
      },
    };
  }, [roster, setNaming, t]);
}
