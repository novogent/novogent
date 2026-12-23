import { fileSize } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { FileText } from "lucide-react";

/** What the card looks like, for a button that is one. */
export const FILE_CARD = "flex h-16 w-52 max-w-full items-center gap-2 rounded-xl bg-fill-1 px-3";

/** A file that is no picture: its icon, name and size. */
export function FileCardContent({ name, size }: { name: string; size: number }) {
  const { i18n } = useTranslation();
  return (
    <>
      <FileText aria-hidden className="size-5 shrink-0 text-accent" />
      <span className="min-w-0">
        <span className="block truncate text-footnote font-medium">{name}</span>
        <span className="block text-caption text-ink-2">{fileSize(size, i18n.language)}</span>
      </span>
    </>
  );
}

export function FileCard({ file }: { file: { name: string; size: number } }) {
  return (
    <span className={FILE_CARD}>
      <FileCardContent name={file.name} size={file.size} />
    </span>
  );
}
