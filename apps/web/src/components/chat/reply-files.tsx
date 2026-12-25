import type { Deliverable } from "@novogent/api/schemas/chat";
import { extensionOf, fileCategory } from "@novogent/api/schemas/file-kinds";
import { fileSize, viewerOf } from "@novogent/core";
import { useVersionsLine } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants, IconButton } from "@novogent/ui/components/button";
import { Spinner } from "@novogent/ui/components/spinner";
import { Link } from "@tanstack/react-router";
import { Download, Play, X } from "lucide-react";
import { lazy, Suspense, useState } from "react";

import { FILE_ICONS } from "@/components/files/icons";
import { ListSkeleton } from "@/components/states";
import { VoiceNote } from "@/components/voice/voice-note";

import { useChatFileDownload } from "./chat-file";
import { openBeside, usePanelFile, type PanelFile } from "./panel-file";
import { StepImage } from "./step-image";

const ChatFile = lazy(() =>
  import("./panel-reader").then((module) => ({ default: module.ChatFile })),
);

/**
 * The files a reply hands over: pictures (charts among them) shown in place, recordings as voice
 * notes to play, other files as cards.
 */
export function ReplyFiles({
  files,
  botId,
  botName,
}: {
  files: Deliverable[];
  botId: string;
  botName: string;
}) {
  const pictures = files.filter((file) => file.kind === "image");
  const recordings = files.filter(
    (file) => file.kind === "file" && fileCategory(file.name) === "audio",
  );
  const documents = files.filter(
    (file) => file.kind === "file" && fileCategory(file.name) !== "audio",
  );
  return (
    <div className="mt-3 flex flex-col gap-2 first:mt-0">
      {pictures.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {pictures.map((file) => (
            <StepImage key={file.path} botId={botId} path={file.path} botName={botName} />
          ))}
        </div>
      ) : null}
      {recordings.map((file) => (
        <VoiceNote key={file.path} botId={botId} path={file.path} />
      ))}
      {documents.map((file) => (
        <div key={file.path} className="flex flex-col items-start gap-1">
          <FileCard file={file} botId={botId} />
          <VersionsLink file={file} />
        </div>
      ))}
    </div>
  );
}

/** The way to a file's earlier versions, once there is something to compare it with. */
function VersionsLink({ file }: { file: Deliverable }) {
  const { t } = useTranslation();
  const versions = useVersionsLine()(file.versions);
  if (!versions?.several) return null;
  return (
    <Link
      to="/files/handed/$fileId"
      params={{ fileId: versions.id }}
      data-versions={file.versions?.count}
      aria-label={t("files.versions.named", { name: file.name, versions: versions.text })}
      className={buttonVariants({ variant: "quiet", size: "sm" })}
    >
      {versions.text}
    </Link>
  );
}

/**
 * A file a Bot handed over, as a card with a download button beside it. In a Bot's chat the card
 * opens the file in the panel (the side panel when wide, the drawer on a phone); where there is no
 * panel, one in the company's working folder opens on the Files page and any other one downloads.
 * A video the browser plays also plays under the card, read only once the person asks.
 */
export function FileCard({ file, botId }: { file: Deliverable; botId: string }) {
  const { t, i18n } = useTranslation();
  const beside = usePanelFile();
  const folderPath = file.folderPath;
  const label = extensionOf(file.name).toUpperCase() || null;
  const Icon = FILE_ICONS[fileCategory(file.name)];
  const size = fileSize(file.size, i18n.language);
  const download = useChatFileDownload(botId);
  const save = () => download.mutate({ door: "deliverable", path: file.path, name: file.name });
  const opens = Boolean(beside || folderPath);
  const playable = viewerOf(file.name) === "video";
  const [playing, setPlaying] = useState(false);
  const body = (
    <>
      <span className="grid size-10 flex-none place-items-center rounded-md bg-accent-soft text-accent">
        <Icon aria-hidden className="size-5" strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="sr-only">
          {opens ? t("chat.replyFile.open") : t("chat.replyFile.download")}{" "}
        </span>
        <span className="block truncate text-subhead font-medium">{file.name}</span>
        <span className="block text-footnote text-ink-2 tabular-nums">
          {label ? t("chat.replyFile.meta", { type: label, size }) : size}
        </span>
      </span>
    </>
  );
  const busy = download.isPending ? (
    <Spinner className="size-4" />
  ) : (
    <Download aria-hidden className="size-4" />
  );
  if (!opens && !playable)
    return (
      <button
        type="button"
        data-file={file.name}
        data-download
        aria-busy={download.isPending || undefined}
        disabled={download.isPending}
        onClick={save}
        className="pressable flex min-h-14 w-full max-w-sm items-center gap-3 rounded-xl bg-fill-1 py-2 pe-3 ps-2 text-start ring-[0.5px] ring-line"
      >
        {body}
        <span className="grid size-8 flex-none place-items-center text-ink-2">{busy}</span>
      </button>
    );
  const panelFile: PanelFile = folderPath
    ? { kind: "folder", path: folderPath }
    : { kind: "chat", door: "deliverable", path: file.path, name: file.name, size: file.size };
  const open = "pressable flex min-w-0 flex-1 items-center gap-3 rounded-lg text-start";
  const card = (
    <div
      data-file={file.name}
      className="flex min-h-14 w-full max-w-sm items-center gap-1 rounded-xl bg-fill-1 py-2 pe-1.5 ps-2 ring-[0.5px] ring-line"
    >
      {folderPath ? (
        <Link
          to="/files/view"
          search={{ path: folderPath }}
          onClick={(event) => openBeside(event, beside, panelFile)}
          data-open
          className={open}
        >
          {body}
        </Link>
      ) : beside ? (
        <button type="button" data-open onClick={() => beside(panelFile)} className={open}>
          {body}
        </button>
      ) : (
        <button
          type="button"
          data-download
          aria-busy={download.isPending || undefined}
          disabled={download.isPending}
          onClick={save}
          className={open}
        >
          {body}
        </button>
      )}
      {playable ? (
        <IconButton
          data-play
          onClick={() => setPlaying((on) => !on)}
          label={
            playing
              ? t("chat.replyFile.closeVideo", { name: file.name })
              : t("chat.replyFile.play", { name: file.name })
          }
          size="md"
        >
          {playing ? <X aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
        </IconButton>
      ) : null}
      {opens ? (
        <IconButton
          data-download
          aria-busy={download.isPending || undefined}
          disabled={download.isPending}
          onClick={save}
          label={t("chat.replyFile.downloadNamed", { name: file.name })}
          size="md"
        >
          {busy}
        </IconButton>
      ) : null}
    </div>
  );
  if (!playable) return card;
  return (
    <div className="flex w-full max-w-sm flex-col gap-2">
      {card}
      {playing ? (
        <Suspense fallback={<ListSkeleton rows={4} />}>
          <ChatFile
            botId={botId}
            file={{
              kind: "chat",
              door: "deliverable",
              path: file.path,
              name: file.name,
              size: file.size,
            }}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
