import { fileSize, isImageType } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { FileText, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { usePageHold } from "@/lib/page-hold";

/** A file picked on this device and not sent yet. */
export interface PickedFile {
  key: string;
  file: File;
  /** An address of the picture on this device, let go when the file is removed. */
  preview?: string;
}

/** The files a form holds until it is sent; the desktop app keeps the page while there are any. */
export function usePickedFiles() {
  const [files, setFiles] = useState<PickedFile[]>([]);
  const counter = useRef(0);
  const held = useRef(files);
  held.current = files;
  usePageHold(files.length > 0);
  useEffect(
    () => () => {
      for (const { preview } of held.current) if (preview) URL.revokeObjectURL(preview);
    },
    [],
  );
  const add = useCallback((picked: readonly File[]) => {
    const added = picked.map((file): PickedFile => {
      counter.current += 1;
      return {
        key: `${counter.current}-${file.name}`,
        file,
        ...(isImageType(file.type) ? { preview: URL.createObjectURL(file) } : {}),
      };
    });
    setFiles((all) => [...all, ...added]);
  }, []);
  const remove = useCallback((key: string) => {
    const gone = held.current.find((each) => each.key === key);
    if (gone?.preview) URL.revokeObjectURL(gone.preview);
    setFiles((all) => all.filter((each) => each.key !== key));
  }, []);
  /** Empties the list; the previews go on with whoever takes the files. */
  const take = useCallback(() => {
    held.current = [];
    setFiles([]);
  }, []);
  return { files, add, remove, take };
}

/** Picked files in a row, as a chat's composer draws them, each with a way to remove it. */
export function PickedFiles({
  files,
  onRemove,
  className,
}: {
  files: readonly PickedFile[];
  onRemove: (key: string) => void;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  if (files.length === 0) return null;
  return (
    <ul className={`flex gap-2 overflow-x-auto pt-2 pe-2 ${className ?? ""}`}>
      {files.map(({ key, file, preview }) => (
        <li key={key} data-picked={file.name} className="relative shrink-0 animate-pop">
          {preview ? (
            <img src={preview} alt={file.name} className="size-16 rounded-xl object-cover" />
          ) : (
            <span className="flex h-16 w-52 items-center gap-2 rounded-xl bg-fill-1 px-3">
              <FileText aria-hidden className="size-5 shrink-0 text-accent" />
              <span className="min-w-0">
                <span className="block truncate text-footnote font-medium">{file.name}</span>
                <span className="block text-caption text-ink-2">
                  {fileSize(file.size, i18n.language)}
                </span>
              </span>
            </span>
          )}
          <button
            type="button"
            onClick={() => onRemove(key)}
            aria-label={t("files.sent.remove", { name: file.name })}
            title={t("files.sent.remove", { name: file.name })}
            className="absolute -top-1.5 -end-1.5 grid size-5.5 place-items-center rounded-full bg-ink text-bg ring-2 ring-elevated after:absolute after:-inset-2.5"
          >
            <X aria-hidden className="size-3" />
          </button>
        </li>
      ))}
    </ul>
  );
}
