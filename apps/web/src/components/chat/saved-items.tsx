import { useSaveMessages } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Bookmark, BookmarkPlus } from "lucide-react";

import { MenuItem } from "@/components/shell/menu";

/** The "+" menu's saved messages: the list, and keeping what stands in the box to use again. */
export function SavedItems({ draft, onOpen }: { draft: string; onOpen: () => void }) {
  const { t } = useTranslation();
  const { keep } = useSaveMessages();
  return (
    <>
      <MenuItem data-composer="saved" icon={<Bookmark aria-hidden />} onClick={onOpen}>
        {t("chat.saved.title")}
      </MenuItem>
      <MenuItem
        data-composer="save-this"
        disabled={draft.trim().length === 0}
        icon={<BookmarkPlus aria-hidden />}
        onClick={() => keep(draft.trim())}
      >
        {t("chat.saved.saveThis")}
      </MenuItem>
    </>
  );
}
