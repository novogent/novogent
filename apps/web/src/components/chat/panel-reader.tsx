import {
  chatFileKey,
  chatPageReader,
  chatSlidesReader,
  markedFileKey,
  UPDATES_IN_PLACE,
  viewerOf,
} from "@novogent/core";
import { useFileEntry, useOpenVersion } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, iconButtonVariants } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowDownToLine, ChevronLeft, Maximize2 } from "lucide-react";
import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { FileReader } from "@/components/files/file-view";
import { SaveAs } from "@/components/files/save-as";
import { readFile, useDownload } from "@/components/files/shared";
import { VersionLine } from "@/components/files/version-line";
import { FileContent, type FileSource } from "@/components/files/viewers";
import { Lightbox, LightboxDownload } from "@/components/lightbox";
import { MarkingContext, useFileMarks, type MarkableFile } from "@/components/marks/marking";
import { usePictureMarks } from "@/components/marks/picture";
import { ListSkeleton } from "@/components/states";
import { useBlobUrl } from "@/lib/use-blob-url";
import { client } from "@/utils/orpc";

import { chatMark, readChatFile, useChatFileDownload } from "./chat-file";
import { panelFileName, type PanelFile } from "./panel-file";

const iconButton = iconButtonVariants({ size: "sm" });

/**
 * A file a chat named, read through its door and shown by its kind, with a line when its Bot changed
 * it. `turns` grows when a turn ends.
 */
export function ChatFile({
  botId,
  file,
  turns,
}: {
  botId: string;
  file: Extract<PanelFile, { kind: "chat" }>;
  turns?: number;
}) {
  const { t } = useTranslation();
  const download = useChatFileDownload(botId);
  const quotes = useContext(MarkingContext)?.quotes;
  const key = markedFileKey(file);
  const version = useOpenVersion(
    { kind: "chat", botId, door: file.door, path: file.path },
    { at: null, size: file.size },
    {
      inPlace: UPDATES_IN_PLACE.has(viewerOf(file.name)),
      heldBy: () => Boolean(quotes?.some(({ mark }) => mark && markedFileKey(mark.file) === key)),
      turns,
    },
  );
  const { at, size } = version.shown;
  const source = useMemo<FileSource>(
    () => ({
      name: file.name,
      size,
      key: (as) => chatFileKey(botId, file, as, { at, size }),
      read: (signal) => readChatFile(file.door, botId, file.path, signal),
      page: chatPageReader(client, file.door, botId, file.path),
      slides: chatSlidesReader(client, file.door, botId, file.path),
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
      mark: chatMark(file),
    }),
    [botId, file, at, size, download, t],
  );
  if (!version.ready) return <ListSkeleton label={t("common.loading")} rows={4} />;
  return (
    <>
      <VersionLine version={version} />
      <FileContent source={source} />
    </>
  );
}

/**
 * One file read inside the side panel, fitted to the panel's width: the way back to the tab under
 * it, the name, a download and, for a working-folder file, its Files page (edit and history).
 */
export function PanelReader({
  botId,
  file,
  turns,
  backLabel,
  onBack,
}: {
  botId: string;
  file: PanelFile;
  /** Grows when a turn ends, when the Bot may have changed the file. */
  turns: number;
  backLabel: string;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const back = useRef<HTMLButtonElement>(null);
  const name = panelFileName(file);
  const folderDownload = useDownload();
  const chatDownload = useChatFileDownload(botId);
  const downloading = folderDownload.isPending || chatDownload.isPending;
  // A file its Bot worked on again has a newer address and stays the one that is open.
  const id = markedFileKey(file);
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
        {viewerOf(name) === "markdown" ? (
          <SaveAs
            look="icon"
            size="sm"
            source={{
              name: name.replace(/\.[^.]+$/, ""),
              text: async () =>
                file.kind === "folder"
                  ? (await readFile(file.path)).text()
                  : (await readChatFile(file.door, botId, file.path)).text(),
              ...(file.kind === "folder" ? { path: file.path } : {}),
            }}
          />
        ) : null}
        {full}
      </div>
      {file.kind === "folder" ? (
        <FileReader key={file.path} path={file.path} turns={turns} />
      ) : (
        <ChatFile key={id} botId={botId} file={file} turns={turns} />
      )}
    </div>
  );
}

/**
 * A picture a tab lists, over the whole app window as every picture opens: its name, a download and
 * the picture fitted below. A working-folder picture is read again on each opening, in case it
 * changed, and not while it is open, when a person may be commenting on it; one a chat named is the
 * chat's own copy.
 */
export function PictureLightbox(props: PictureLightboxProps) {
  const { file } = props;
  if (file.kind === "folder") return <FolderPicture {...props} path={file.path} />;
  return <PictureShown {...props} mark={chatMark(file)} />;
}

interface PictureLightboxProps {
  botId: string;
  file: PanelFile;
  onClose: () => void;
}

/** The version a comment on a working-folder picture names comes from its folder's listing. */
function FolderPicture({ path, ...props }: PictureLightboxProps & { path: string }) {
  const { entry: known, listing } = useFileEntry(path);
  // The picture on the screen is the one read as it opened, so its version is the first one listed
  // then: a listing kept from before may name an older one.
  const listed = listing.isFetching ? undefined : known;
  const [first, setFirst] = useState(listed);
  useEffect(() => setFirst((now) => now ?? listed), [listed]);
  const entry = first ?? listed;
  return (
    <PictureShown
      {...props}
      mark={
        entry
          ? {
              file: { kind: "folder", path },
              name: entry.name,
              at: entry.at,
              size: entry.size,
            }
          : null
      }
    />
  );
}

function PictureShown({
  botId,
  file,
  mark,
  onClose,
}: PictureLightboxProps & { mark: MarkableFile | null }) {
  const { t } = useTranslation();
  const name = panelFileName(file);
  const marks = usePictureMarks(useFileMarks(mark), name);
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
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    meta: { ownErrorState: true },
  });
  const url = useBlobUrl(picture.data);
  return (
    <Lightbox
      open
      onClose={onClose}
      title={name}
      actions={
        <>
          {url && !broken ? marks.button : null}
          <LightboxDownload
            name={name}
            busy={folderDownload.isPending || chatDownload.isPending}
            onDownload={() =>
              file.kind === "folder" ? folderDownload.mutate(file.path) : chatDownload.mutate(file)
            }
          />
        </>
      }
    >
      {picture.isError || broken ? (
        <p className="text-subhead text-ink-2">{t("files.view.loadError")}</p>
      ) : url ? (
        <>
          <img
            src={url}
            alt={name}
            data-lightbox-image
            onError={() => setBroken(true)}
            className="max-h-full max-w-full object-contain"
          />
          {marks.overlay}
        </>
      ) : null}
    </Lightbox>
  );
}
