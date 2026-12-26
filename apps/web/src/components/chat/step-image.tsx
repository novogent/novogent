import { readFileRef } from "@novogent/api/schemas/file-ref";
import { chatImageCopies, chatImageKey } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { ImageOff } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { Lightbox, LightboxDownload } from "@/components/lightbox";
import { useFileMarks, type MarkableFile } from "@/components/marks/marking";
import { usePictureMarks } from "@/components/marks/picture";
import { pictureOnComputer } from "@/lib/desktop";
import { useBlobUrl } from "@/lib/use-blob-url";
import { queryClient } from "@/utils/orpc";

import { chatMark, readChatFile, useChatFileDownload } from "./chat-file";

const nameOf = (path: string) => path.split(/[\\/]/).pop() || path;

/** Why a picture shows no picture: one line in its place, not an empty box. */
function PictureNote({ text }: { text: string }) {
  return (
    <span
      data-picture-note
      className="inline-flex max-w-full items-start gap-2 rounded-lg bg-fill-1 px-3 py-2 text-footnote text-ink-2"
    >
      <ImageOff aria-hidden className="mt-0.5 size-4 flex-none" />
      <span className="min-w-0 wrap-break-word">{text}</span>
    </span>
  );
}

/**
 * A picture a step produced, a reply handed over or a person attached, read through the server's
 * picture door. Pressed, it opens in a lightbox over the app window on every device, with a
 * download, so it never takes the app's window away. The door reads only the folders Hermes keeps
 * files in; a picture a step left elsewhere on the computer shows in the desktop app on that
 * computer, read there, and is a note everywhere else.
 */
export function StepImage({
  botId,
  path,
  botName,
  size = "md",
}: {
  botId: string;
  path: string;
  botName: string;
  size?: "sm" | "md";
}) {
  const { t } = useTranslation();
  const download = useChatFileDownload(botId);
  const [localGone, setLocalGone] = useState(false);
  const image = useQuery<Blob>({
    queryKey: chatImageKey(botId, path),
    queryFn: ({ signal }) => readChatFile("image", botId, path, signal),
    // A newer version is read under a key of its own; the copy at hand shows until it is here.
    placeholderData: () =>
      queryClient
        .getQueriesData<Blob>({ queryKey: chatImageCopies(botId, path) })
        .findLast(([, copy]) => copy)?.[1],
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
    meta: { ownErrorState: true },
  });
  const url = useBlobUrl(image.data);
  // One box from placeholder to picture or failure: a picture that took its own size on load would
  // move everything above it in a chat that keeps to its newest line. 4:3 is a default chart's shape.
  const box = size === "sm" ? "size-28 min-[640px]:size-36" : "aspect-4/3 w-72 max-w-full";
  const name = nameOf(path);
  const mark = useMemo(() => chatMark({ door: "image", path, name, size: null }), [path, name]);
  const refused = image.error instanceof ORPCError && image.error.code === "NOT_FOUND";
  if (refused) {
    if (!pictureOnComputer) return <PictureNote text={t("chat.pictureElsewhere", { name })} />;
    if (localGone) return <PictureNote text={t("chat.pictureGone", { name })} />;
    return (
      <Picture
        src={pictureOnComputer(readFileRef(path)?.path ?? path)}
        alt={t("chat.picture", { name: botName })}
        name={name}
        box={box}
        cover={size === "sm"}
        onError={() => setLocalGone(true)}
      />
    );
  }
  if (image.isError) {
    return (
      <span
        className={`inline-flex flex-col items-center justify-center gap-2 rounded-xl bg-fill-1 px-3 text-center text-footnote text-ink-2 ${box}`}
      >
        <ImageOff aria-hidden className="size-4 flex-none" />
        {t("chat.pictureFailed")}
      </span>
    );
  }
  if (!url) return <span aria-hidden className={`block rounded-xl bg-fill-1 ${box}`} />;
  return (
    <Picture
      src={url}
      alt={t("chat.picture", { name: botName })}
      name={name}
      box={box}
      cover={size === "sm"}
      mark={mark}
      download={
        <LightboxDownload
          name={name}
          busy={download.isPending}
          onDownload={() => download.mutate({ door: "image", path, name })}
        />
      }
    />
  );
}

/** A picture in its box that opens in the lightbox, with a download where the page can give one. */
export function Picture({
  src,
  alt,
  name,
  box,
  cover,
  download,
  mark = null,
  onError,
}: {
  src: string;
  alt: string;
  name: string;
  box: string;
  cover: boolean;
  download?: ReactNode;
  /** The picture as a comment on it names it; none for one its Bot could not find. */
  mark?: MarkableFile | null;
  onError?: () => void;
}) {
  const [full, setFull] = useState(false);
  const marks = usePictureMarks(useFileMarks(mark), name);
  return (
    <>
      <button
        type="button"
        data-picture={name}
        onClick={() => setFull(true)}
        className="pressable block card overflow-hidden"
      >
        <img
          src={src}
          alt={alt}
          onError={onError}
          // The whole picture shows, never enlarged; a photo a person attached fills its square.
          className={`${box} ${cover ? "object-cover" : "object-scale-down"}`}
        />
      </button>
      <Lightbox
        open={full}
        onClose={() => setFull(false)}
        title={name}
        actions={
          <>
            {marks.button}
            {download}
          </>
        }
      >
        <img
          src={src}
          alt={alt}
          data-lightbox-image
          className="max-h-full max-w-full object-contain"
        />
        {marks.overlay}
      </Lightbox>
    </>
  );
}
