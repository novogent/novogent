import { fileSize } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, FileText, ImageOff } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Sheet } from "@/components/bot-page/sheet";
import { Picture } from "@/components/chat/step-image";
import { LightboxDownload } from "@/components/lightbox";
import { saveFile } from "@/lib/save-file";

import { FileContent, type FileSource } from "./viewers";

/** A file kept with a message or a task, read through its own procedure. */
export interface SentFile {
  name: string;
  size: number;
  /** Shown as a picture in the page. */
  picture: boolean;
  /** Names the file in the query cache; its content never changes under one. */
  key: readonly unknown[];
  read: (signal?: AbortSignal) => Promise<Blob>;
}

function useSave(file: SentFile) {
  const { t } = useTranslation();
  return useMutation({
    mutationFn: async () => saveFile(await file.read(), file.name),
    onError: () => toast.error(t("files.sent.failed", { name: file.name })),
  });
}

function SentPicture({ file }: { file: SentFile }) {
  const { t } = useTranslation();
  const save = useSave(file);
  const picture = useQuery({
    queryKey: [...file.key, "blob"],
    queryFn: ({ signal }) => file.read(signal),
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
    meta: { ownErrorState: true },
  });
  const url = useMemo(
    () => (picture.data ? URL.createObjectURL(picture.data) : null),
    [picture.data],
  );
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  const box = "size-28 min-[640px]:size-36";
  if (picture.isError)
    return (
      <span
        className={`inline-flex flex-col items-center justify-center gap-2 rounded-xl bg-fill-1 px-3 text-center text-footnote text-ink-2 ${box}`}
      >
        <ImageOff aria-hidden className="size-4 flex-none" />
        {t("chat.pictureFailed")}
      </span>
    );
  if (!url) return <span aria-hidden className={`block rounded-xl bg-fill-1 ${box}`} />;
  return (
    <Picture
      src={url}
      alt={file.name}
      name={file.name}
      box={box}
      cover
      download={
        <LightboxDownload name={file.name} busy={save.isPending} onDownload={() => save.mutate()} />
      }
    />
  );
}

function SentDocument({ file }: { file: SentFile }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const save = useSave(file);
  const download = (
    <Button
      variant="primary"
      data-action="download"
      busy={save.isPending}
      onClick={() => save.mutate()}
      icon={<ArrowDownToLine aria-hidden strokeWidth={1.85} />}
    >
      {t("files.download")}
    </Button>
  );
  const source: FileSource = {
    name: file.name,
    size: file.size,
    key: (as) => [...file.key, as],
    read: file.read,
    page: null,
    src: null,
    elsewhere: download,
  };
  return (
    <>
      <button
        type="button"
        data-sent-file={file.name}
        onClick={() => setOpen(true)}
        className="pressable flex h-16 w-52 max-w-full items-center gap-2 rounded-xl bg-fill-1 px-3 text-start hover:bg-fill-2"
      >
        <FileText aria-hidden className="size-5 shrink-0 text-accent" />
        <span className="min-w-0">
          <span className="block truncate text-footnote font-medium">{file.name}</span>
          <span className="block text-caption text-ink-2">
            {fileSize(file.size, i18n.language)}
          </span>
        </span>
      </button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={<span className="break-all">{file.name}</span>}
        width="split"
        footer={download}
      >
        <FileContent source={source} />
      </Sheet>
    </>
  );
}

/** A picture as its thumbnail, any other file as a card; both open in the app and can be saved. */
export function SentFileView({ file }: { file: SentFile }) {
  return file.picture ? <SentPicture file={file} /> : <SentDocument file={file} />;
}
