import { type Editing, useEntryEdit } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";

import { MoveSheet, NameSheet } from "./sheets";

/**
 * The sheet of the write a person started from a folder's list: a new folder in `path`, a rename or
 * a move; a refusal shows in the sheet, which stays open.
 */
export function EditSheet({
  path,
  editing,
  onClose,
  onMoved,
}: {
  path: string;
  editing: Editing | null;
  onClose: () => void;
  /** After a move: the moved entries left the list, so their selection goes. */
  onMoved?: () => void;
}) {
  const { t } = useTranslation();
  const edit = useEntryEdit(path, onClose, onMoved);
  const shared = {
    error: edit.error,
    pending: edit.pending,
    onOpenChange: (open: boolean) => (open ? undefined : edit.end()),
  };
  return editing?.kind === "new-folder" ? (
    <NameSheet
      title={t("files.newFolder")}
      action={t("files.create")}
      {...shared}
      onName={edit.make}
    />
  ) : editing?.kind === "rename" ? (
    <NameSheet
      title={t("files.rename")}
      action={t("files.save")}
      initial={editing.entry.name}
      {...shared}
      onName={(name) => edit.rename(editing.entry, name)}
    />
  ) : editing?.kind === "move" ? (
    <MoveSheet
      entries={editing.entries}
      {...shared}
      onMove={(parent) => edit.move(editing.entries, parent)}
    />
  ) : null;
}
