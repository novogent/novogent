import type { FolderEntry } from "@novogent/api/schemas/files";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { ArrowDownToLine, FolderInput, Trash2 } from "lucide-react";

import { SelectionToolbar } from "@/components/selection-toolbar";

import { useFileArchives } from "./archives";
import { useDownload } from "./shared";

/**
 * In place of the filters while entries are picked: how many, all or none, and what can be done
 * to them at once (move, download as one zip, delete with one undo). One file stays a plain file.
 */
export function SelectionBar({
  entries,
  picked,
  onPick,
  onMove,
  onDelete,
  deleting,
}: {
  /** The entries the list shows, which "all" picks. */
  entries: readonly FolderEntry[];
  picked: readonly FolderEntry[];
  onPick: (paths: readonly string[]) => void;
  onMove: () => void;
  onDelete: () => void;
  deleting: boolean;
}) {
  const { t } = useTranslation();
  const file = useDownload();
  const { download } = useFileArchives();
  const single = picked.length === 1 && !picked[0]?.folder ? picked[0] : undefined;
  return (
    <SelectionToolbar
      label={t("files.select.label")}
      allLabel={t("files.select.all")}
      clearLabel={t("files.select.clear")}
      count={picked.length}
      total={entries.length}
      words={t("files.select.count", { count: picked.length })}
      onAll={(all) => onPick(all ? entries.map((entry) => entry.path) : [])}
      onClear={() => onPick([])}
    >
      <Button
        variant="accent"
        data-action="move-picked"
        icon={<FolderInput aria-hidden strokeWidth={2} />}
        onClick={onMove}
      >
        {t("files.move")}
      </Button>
      <Button
        variant="accent"
        data-action="download-picked"
        busy={file.isPending || download.isPending}
        icon={<ArrowDownToLine aria-hidden strokeWidth={2} />}
        onClick={() =>
          single ? file.mutate(single.path) : download.mutate(picked.map((entry) => entry.path))
        }
      >
        {t("files.download")}
      </Button>
      <Button
        variant="quietDanger"
        data-action="delete-picked"
        busy={deleting}
        icon={<Trash2 aria-hidden strokeWidth={2} />}
        onClick={onDelete}
      >
        {t("files.delete")}
      </Button>
    </SelectionToolbar>
  );
}
