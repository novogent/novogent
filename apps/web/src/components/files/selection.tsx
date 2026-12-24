import type { FolderEntry } from "@novogent/api/schemas/files";
import { nameOf } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { ArrowDownToLine, Check, FolderInput, Minus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { downloadFile } from "./shared";

/**
 * The round mark that picks an entry, drawn over a visually hidden checkbox so the keyboard and a
 * screen reader treat it as one. `mixed` is the bar's "all" while only some are picked.
 */
export function PickMark({
  label,
  checked,
  mixed = false,
  onChange,
  className,
  ...data
}: {
  label: string;
  checked: boolean;
  mixed?: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
} & { [hook: `data-${string}`]: string | undefined }) {
  const on = checked || mixed;
  return (
    <label
      title={label}
      className={cn(
        "relative grid size-8 flex-none cursor-pointer place-items-center rounded-full has-focus-visible:outline-2 has-focus-visible:outline-focus-ring pointer-coarse:size-11",
        className,
      )}
    >
      <input
        type="checkbox"
        className="sr-only"
        aria-label={label}
        checked={checked}
        ref={(input) => {
          if (input) input.indeterminate = mixed && !checked;
        }}
        onChange={(event) => onChange(event.target.checked)}
        {...data}
      />
      <span
        aria-hidden
        className={cn(
          "grid size-5 place-items-center rounded-full transition-colors",
          on ? "bg-accent text-accent-ink" : "bg-elevated ring-[1.5px] ring-line-strong ring-inset",
        )}
      >
        {checked ? (
          <Check className="size-3.5" strokeWidth={3} />
        ) : mixed ? (
          <Minus className="size-3.5" strokeWidth={3} />
        ) : null}
      </span>
    </label>
  );
}

/** Downloads each file picked, one after another; a folder has nothing to download. */
function useDownloadMany() {
  const { t } = useTranslation();
  return useMutation({
    mutationFn: async (paths: readonly string[]) => {
      for (const path of paths)
        await downloadFile(path).catch(() =>
          toast.error(t("files.downloadFailed", { name: nameOf(path) })),
        );
    },
  });
}

/**
 * In place of the filters while entries are picked: how many, all or none, and what can be done
 * to them at once (move, download the files, delete with one undo).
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
  const download = useDownloadMany();
  const files = picked.filter((entry) => !entry.folder).map((entry) => entry.path);
  const all = picked.length === entries.length;
  return (
    <div
      role="toolbar"
      aria-label={t("files.select.label")}
      data-selection-bar
      className="sticky top-[calc(var(--ng-page-top)+3.5rem)] z-10 flex min-h-11 flex-wrap items-center gap-1 rounded-xl bg-elevated py-1 ps-1.5 pe-1 shadow-float"
    >
      <PickMark
        label={t("files.select.all")}
        checked={all}
        mixed={!all}
        onChange={(on) => onPick(on ? entries.map((entry) => entry.path) : [])}
        data-pick-all=""
      />
      <p role="status" className="me-auto px-1 text-subhead font-semibold tabular-nums">
        {t("files.select.count", { count: picked.length })}
      </p>
      <Button
        variant="accent"
        data-action="move-picked"
        icon={<FolderInput aria-hidden strokeWidth={2} />}
        onClick={onMove}
      >
        {t("files.move")}
      </Button>
      {files.length ? (
        <Button
          variant="accent"
          data-action="download-picked"
          busy={download.isPending}
          icon={<ArrowDownToLine aria-hidden strokeWidth={2} />}
          onClick={() => download.mutate(files)}
        >
          {t("files.download")}
        </Button>
      ) : null}
      <Button
        variant="quietDanger"
        data-action="delete-picked"
        busy={deleting}
        icon={<Trash2 aria-hidden strokeWidth={2} />}
        onClick={onDelete}
      >
        {t("files.delete")}
      </Button>
      <IconButton label={t("files.select.clear")} size="sm" onClick={() => onPick([])}>
        <X aria-hidden />
      </IconButton>
    </div>
  );
}
