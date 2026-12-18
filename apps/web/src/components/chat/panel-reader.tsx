import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, iconButtonVariants } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowDownToLine, ChevronLeft, Maximize2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { FileReader } from "@/components/files/file-view";
import { readFile, useDownload } from "@/components/files/shared";
import { FileContent, type FileSource } from "@/components/files/viewers";
import { Lightbox, LightboxDownload } from "@/components/lightbox";

import { chatFileKey, readChatFile, readChatPage, useChatFileDownload } from "./chat-file";
import { panelFileName, type PanelFile } from "./panel-file";

const iconButton = iconButtonVariants({ size: "sm" });

/** A file a chat named, read through its door and shown by its kind. */
export function ChatFile({
  botId,
  file,
}: {
  botId: string;
  file: Extract<PanelFile, { kind: "chat" }>;
}) {
  const { t } = useTranslation();
  const download = useChatFileDownload(botId);
  const source = useMemo<FileSource>(
    () => ({
      name: file.name,
      size: file.size,
      key: (as) => chatFileKey(botId, file, as),
      read: (signal) => readChatFile(file.door, botId, file.path, signal),
      page: readChatPage(file.door, botId, file.path),
      src: null,
      elsewhere: (
        <Button
          variant="primary"
          data-action="download"
          busy={download.isPending}
          onClick={() => download.mutate(file)}
          icon={<ArrowDownToLine aria-hidden strokeWidth={1.85} />}
        >
          {t("files.download")}
        </Button>
      ),
    }),
    [botId, file, download, t],
  );
  return <FileContent source={source} />;
}

/**
 * One file read inside the side panel, fitted to the panel's width: the way back to the tab under
 * it, the name, a download and, for a working-folder file, its Files page (edit and history).
 */
export function PanelReader({
  botId,
  file,
  backLabel,
  onBack,
}: {
  botId: string;
  file: PanelFile;
  backLabel: string;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const back = useRef<HTMLButtonElement>(null);
  const name = panelFileName(file);
  const folderDownload = useDownload();
  const chatDownload = useChatFileDownload(botId);
  const downloading = folderDownload.isPending || chatDownload.isPending;
  const id = file.kind === "folder" ? file.path : `${file.door}:${file.path}`;
  useEffect(() => back.current?.focus(), [id]);
  let full: ReactNode = null;
  if (file.kind === "folder")
    full = (
      <Link
        to="/files/view"
        search={{ path: file.path }}
        data-panel-full
        aria-label={t("chat.panel.openInFiles", { file: name })}
        title={t("chat.panel.filesPage")}
        className={iconButton}
      >
        <Maximize2 aria-hidden strokeWidth={1.85} />
      </Link>
    );
  return (
    <div data-panel-reader={name} className="flex flex-col gap-3 px-3 pt-1">
      <div className="flex items-center gap-1">
        <button
          ref={back}
          type="button"
          data-panel-back
          onClick={onBack}
          aria-label={backLabel}
          title={backLabel}
          className={iconButton}
        >
          <ChevronLeft aria-hidden strokeWidth={2} />
        </button>
        <h3 title={name} dir="auto" className="min-w-0 flex-1 truncate text-subhead font-semibold">
          {name}
        </h3>
        <IconButton
          data-panel-download
          disabled={downloading}
          aria-busy={downloading || undefined}
          onClick={() =>
            file.kind === "folder" ? folderDownload.mutate(file.path) : chatDownload.mutate(file)
          }
          label={t("chat.replyFile.downloadNamed", { name })}
          size="sm"
        >
          {downloading ? <Spinner /> : <ArrowDownToLine aria-hidden strokeWidth={1.85} />}
        </IconButton>
        {full}
      </div>
      {file.kind === "folder" ? (
        <FileReader key={file.path} path={file.path} />
      ) : (
        <ChatFile key={id} botId={botId} file={file} />
      )}
    </div>
  );
}

/**
 * A picture a tab lists, over the whole app window as every picture opens: its name, a download and
 * the picture fitted below. A working-folder picture is read again on each opening, in case it
 * changed; one a chat named is the chat's own copy.
 */
export function PictureLightbox({
  botId,
  file,
  onClose,
}: {
  botId: string;
  file: PanelFile;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const name = panelFileName(file);
  const folderDownload = useDownload();
  const chatDownload = useChatFileDownload(botId);
  const [broken, setBroken] = useState(false);
  const picture = useQuery({
    queryKey:
      file.kind === "folder"
        ? ["files", "blob", file.path, "picture"]
        : chatFileKey(botId, file, "blob"),
    queryFn: async ({ signal }) =>
      file.kind === "folder"
        ? (await readFile(file.path, signal)).blob()
        : readChatFile(file.door, botId, file.path, signal),
    staleTime: file.kind === "folder" ? 0 : Number.POSITIVE_INFINITY,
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
  return (
    <Lightbox
      open
      onClose={onClose}
      title={name}
      actions={
        <LightboxDownload
          name={name}
          busy={folderDownload.isPending || chatDownload.isPending}
          onDownload={() =>
            file.kind === "folder" ? folderDownload.mutate(file.path) : chatDownload.mutate(file)
          }
        />
      }
    >
      {picture.isError || broken ? (
        <p className="text-subhead text-ink-2">{t("files.view.loadError")}</p>
      ) : url ? (
        <img
          src={url}
          alt={name}
          data-lightbox-image
          onError={() => setBroken(true)}
          className="max-h-full max-w-full object-contain"
        />
      ) : null}
    </Lightbox>
  );
}
