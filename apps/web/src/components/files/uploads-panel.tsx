import { UPLOAD_MAX_BYTES } from "@novogent/api/schemas/files";
import { fileSize, type UploadItem } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { RotateCw, X } from "lucide-react";

import { uploads, useUploads } from "./shared";

function UploadRow({ item }: { item: UploadItem }) {
  const { t, i18n } = useTranslation();
  const size = (bytes: number) => fileSize(bytes, i18n.language);
  const share = item.size === 0 ? 1 : item.sent / item.size;
  const over = item.state === "done" || item.state === "failed" || item.state === "cancelled";
  const said =
    item.state === "queued"
      ? t("files.uploads.queued")
      : item.state === "sending"
        ? t("files.uploads.sending", { sent: size(item.sent), size: size(item.size) })
        : item.state === "waiting"
          ? t("files.uploads.waiting")
          : item.state === "done"
            ? t("files.uploads.done")
            : item.state === "cancelled"
              ? t("files.uploads.cancelled")
              : item.failure === "too-large"
                ? t("files.uploads.tooLarge")
                : item.failure === "not-allowed"
                  ? t("files.uploads.notAllowed")
                  : item.failure === "gone"
                    ? t("files.uploads.gone")
                    : t("files.uploads.connection");
  return (
    <li
      data-upload={item.name}
      data-state={item.state}
      className="px-4 py-2.5 not-first:separator-t"
    >
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-subhead">{item.name}</span>
          <span
            className={cn(
              "block text-footnote text-pretty",
              item.state === "failed" ? "text-danger" : "text-ink-2",
            )}
          >
            {said}
          </span>
        </span>
        {item.state === "failed" || item.state === "cancelled" ? (
          <IconButton
            data-upload-retry
            label={t("files.uploads.retry", { name: item.name })}
            onClick={() => uploads.retry(item.key)}
          >
            <RotateCw aria-hidden strokeWidth={2} />
          </IconButton>
        ) : over ? null : (
          <IconButton
            data-upload-cancel
            label={t("files.uploads.cancel", { name: item.name })}
            onClick={() => uploads.cancel(item.key)}
          >
            <X aria-hidden strokeWidth={2} />
          </IconButton>
        )}
      </div>
      {over ? null : (
        <div
          role="progressbar"
          aria-label={item.name}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(share * 100)}
          className="mt-2 h-1 overflow-hidden rounded-full bg-fill-2"
        >
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none",
              item.state === "waiting" ? "bg-warning" : "bg-accent",
            )}
            style={{ width: `${Math.max(2, share * 100)}%` }}
          />
        </div>
      )}
    </li>
  );
}

export function UploadsPanel() {
  const { t } = useTranslation();
  const items = useUploads();
  if (items.length === 0) return null;
  const anyOver = items.some(
    (item) => item.state === "done" || item.state === "failed" || item.state === "cancelled",
  );
  return (
    <section id="uploads" aria-labelledby="uploads-title" className="space-y-2">
      <div className="flex min-h-8 items-center justify-between gap-3 px-4">
        <h2 id="uploads-title" className="text-footnote font-semibold text-ink-2">
          {t("files.uploads.title")}
        </h2>
        {anyOver ? (
          <Button variant="accent" size="sm" onClick={() => uploads.clear()} className="-me-3">
            {t("files.uploads.clear")}
          </Button>
        ) : null}
      </div>
      <ul className="card overflow-hidden" aria-live="polite">
        {items.map((item) => (
          <UploadRow key={item.key} item={item} />
        ))}
      </ul>
    </section>
  );
}

/** Sends picked or dropped files to `parent`; a file over the upload cap is refused at once. */
export function sendFiles(files: readonly File[], parent: string, tooBig: (name: string) => void) {
  const fits = files.filter((file) => {
    if (file.size <= UPLOAD_MAX_BYTES) return true;
    tooBig(file.name);
    return false;
  });
  uploads.add(
    fits.map((file) => ({ file, name: file.name })),
    parent,
  );
}
