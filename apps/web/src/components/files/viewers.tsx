import { extensionOf } from "@novogent/api/schemas/file-kinds";
import {
  FRAME_KIT_CSS,
  framed,
  frameScript,
  splitFrontMatter,
  VIEW_LIMIT,
  viewerOf,
  type FileViewer,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Segmented } from "@novogent/ui/components/segmented";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Expand, Maximize, Scan } from "lucide-react";
import {
  Fragment,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { CodeBlock, Markdown } from "@/components/chat/markdown";
import { Lightbox } from "@/components/lightbox";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { PAGE_SANDBOX, useFrameLocale, useThemeHead } from "@/lib/page-frame";
import { client } from "@/utils/orpc";

import { ActionPill, DownloadButton, OpenButtons, type ListedFile } from "./file-actions";
import { fileUrl, nameOf, readFile } from "./shared";

// The heavy readers load only when a file of their kind opens.
const PdfReader = lazy(() => import("./pdf-reader"));
const CsvReader = lazy(() => import("./csv-reader"));
const XlsxReader = lazy(() => import("./xlsx-reader"));
const DocxReader = lazy(() => import("./docx-reader"));

// Extensions the highlighter knows under another language's name; every other one is its own alias.
const CODE_LANGUAGE: Record<string, string> = {
  geojson: "json",
  jsonl: "json",
  kml: "xml",
  gpx: "xml",
};

/** JSON laid out for reading; text that does not parse, or is too long to lay out, as written. */
function prettyJson(text: string): string {
  if (text.length > 2 * 1024 * 1024) return text;
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

/**
 * Where a reader takes a file from: the working folder through the server's file route, or a door
 * a chat's files are read through.
 */
export interface FileSource {
  name: string;
  /** Bytes, when known: a larger file than its viewer takes is not read. */
  size: number | null;
  /** Names the file's content in the query cache, read as text, bytes or a blob. */
  key: (as: "text" | "bytes" | "blob" | "page") => readonly unknown[];
  read: (signal?: AbortSignal) => Promise<Blob>;
  /** A web page with the pictures it names put in, for its frame; null draws the page as written. */
  page: ((signal?: AbortSignal) => Promise<string>) | null;
  /** An address a picture or a player loads itself; null reads the file through `read` first. */
  src: string | null;
  /** What it offers when it cannot show here: a download, and other apps to open it in. */
  elsewhere: ReactNode;
}

/** A working-folder file as a reader's source; `at` (its last change) reads it again once it changed. */
function folderSource(file: ListedFile): FileSource {
  return {
    name: nameOf(file.path),
    size: file.size,
    key: (as) => ["files", as, file.path, file.at],
    read: async (signal) => (await readFile(file.path, signal)).blob(),
    page: async (signal) => (await client.files.page({ path: file.path }, { signal })).text,
    src: `${fileUrl(file.path)}&v=${file.at ?? 0}`,
    elsewhere: (
      <>
        <DownloadButton path={file.path} primary />
        <OpenButtons file={file} />
      </>
    ),
  };
}

/** What a file offers when it cannot show here: download it, or open it in another app. */
function ElsewhereNotice({ source, children }: { source: FileSource; children: ReactNode }) {
  return (
    <EmptyState
      action={<div className="flex flex-wrap justify-center gap-2">{source.elsewhere}</div>}
    >
      {children}
    </EmptyState>
  );
}

function useText(source: FileSource) {
  return useQuery({
    queryKey: source.key("text"),
    queryFn: async ({ signal }) => (await source.read(signal)).text(),
    staleTime: Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });
}

function useBytes(source: FileSource) {
  return useQuery({
    queryKey: source.key("bytes"),
    queryFn: async ({ signal }) => (await source.read(signal)).arrayBuffer(),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    meta: { ownErrorState: true },
  });
}

/** The source's own address, or an object URL of its bytes for as long as it shows. */
function useSrc(source: FileSource): { src: string | null; failed: boolean } {
  const blob = useQuery({
    queryKey: source.key("blob"),
    queryFn: ({ signal }) => source.read(signal),
    staleTime: Number.POSITIVE_INFINITY,
    enabled: source.src === null,
    meta: { ownErrorState: true },
  });
  const url = useMemo(() => (blob.data ? URL.createObjectURL(blob.data) : null), [blob.data]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return { src: source.src ?? url, failed: blob.isError };
}

function ImageView({ src, name, onError }: { src: string; name: string; onError: () => void }) {
  const { t } = useTranslation();
  const [actual, setActual] = useState(false);
  const [full, setFull] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div
        className={cn(
          "overflow-auto rounded-xl bg-fill-1 p-2",
          actual ? "max-h-[75dvh]" : "grid place-items-center",
        )}
      >
        <img
          src={src}
          alt={name}
          data-image
          onError={onError}
          className={cn(
            "rounded-lg",
            actual ? "max-w-none" : "max-h-[75dvh] max-w-full object-contain",
          )}
        />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <ActionPill
          data-action="zoom"
          aria-pressed={actual}
          icon={actual ? Scan : Maximize}
          label={actual ? t("files.view.fit") : t("files.view.actualSize")}
          onClick={() => setActual((now) => !now)}
        />
        <ActionPill
          data-action="full-screen"
          icon={Expand}
          label={t("common.fullScreen")}
          onClick={() => setFull(true)}
        />
      </div>
      <Lightbox open={full} onClose={() => setFull(false)} title={name}>
        <img
          src={src}
          alt={name}
          data-lightbox-image
          className="max-h-full max-w-full object-contain"
        />
      </Lightbox>
    </div>
  );
}

/** A drawing (.svg) as a picture: in an image nothing of it runs and nothing loads. */
function SvgView({ text, name, onError }: { text: string; name: string; onError: () => void }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [text]);
  return src ? <ImageView src={src} name={name} onError={onError} /> : null;
}

/**
 * A web page of the working folder, drawn live like a reply's preview (ADR-025) with the pictures
 * it names put in, or its code. A page whose pictures cannot be read is drawn as written.
 */
function HtmlView({ source, text, name }: { source: FileSource; text: string; name: string }) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  // A page a chat showed draws the same here: the kit, and `window.novogent` with no host to prompt.
  const head = useThemeHead(box, FRAME_KIT_CSS);
  const locale = useFrameLocale();
  const withPictures = useQuery({
    queryKey: source.key("page"),
    queryFn: ({ signal }) => (source.page ?? (async () => text))(signal),
    enabled: source.page !== null,
    retry: false,
    meta: { ownErrorState: true },
  });
  const page = source.page === null || withPictures.isError ? text : withPictures.data;
  const [shown, setShown] = useState<"page" | "code">("page");
  const [full, setFull] = useState(false);
  return (
    <div ref={box} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented
          look="view"
          legend={t("files.view.showAs")}
          value={shown}
          options={[
            { value: "page", label: t("files.view.rendered"), name: t("files.view.rendered") },
            { value: "code", label: t("files.view.source"), name: t("files.view.source") },
          ]}
          onChange={setShown}
        />
        {shown === "page" && head ? (
          <ActionPill
            data-action="full-screen"
            icon={Expand}
            label={t("common.fullScreen")}
            onClick={() => setFull(true)}
          />
        ) : null}
      </div>
      {shown === "code" ? (
        <CodeBlock lang="html" code={text} />
      ) : head && page !== undefined ? (
        <iframe
          data-html
          title={name}
          sandbox={PAGE_SANDBOX}
          allow="fullscreen; clipboard-write"
          allowFullScreen
          srcDoc={framed(page, head + frameScript({ host: null, locale }))}
          className="h-[min(75dvh,900px)] w-full rounded-xl border-0 bg-transparent ring-[0.5px] ring-line"
        />
      ) : (
        <div
          role="status"
          aria-label={t("common.loading")}
          className="h-[min(75dvh,900px)] w-full animate-pulse rounded-xl bg-fill-1"
        />
      )}
      {head && page !== undefined ? (
        <Lightbox
          open={full}
          onClose={() => setFull(false)}
          title={name}
          className="place-items-stretch px-0 pb-0"
        >
          <iframe
            title={name}
            sandbox={PAGE_SANDBOX}
            allow="fullscreen; clipboard-write"
            allowFullScreen
            srcDoc={framed(page, head + frameScript({ host: null, locale }))}
            className="size-full border-0 bg-transparent"
          />
        </Lightbox>
      ) : null}
    </div>
  );
}

/**
 * A Markdown file: its front matter as the facts it names (or as YAML when it holds more than
 * names and values), then the text, so the block never reads as a rule and a heading.
 */
function MarkdownFile({ text }: { text: string }) {
  const { t } = useTranslation();
  const { front, body } = useMemo(() => splitFrontMatter(text), [text]);
  return (
    <article data-markdown className="rounded-xl bg-fill-1 px-5 py-4 text-body">
      {front?.fields?.length ? (
        <dl
          data-front-matter
          aria-label={t("files.view.frontMatter")}
          className="mb-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-lg bg-fill-2 px-4 py-3 text-subhead"
        >
          {front.fields.map((field) => (
            <Fragment key={field.name}>
              <dt className="text-ink-2">{field.name}</dt>
              <dd className="break-words">{field.value}</dd>
            </Fragment>
          ))}
        </dl>
      ) : front && front.fields === null ? (
        <div data-front-matter className="mb-4">
          <CodeBlock lang="yaml" code={front.yaml} />
        </div>
      ) : null}
      <Markdown text={body} />
    </article>
  );
}

function TextReader({
  source,
  viewer,
  onBroken,
}: {
  source: FileSource;
  viewer: FileViewer;
  onBroken: () => void;
}) {
  const { t } = useTranslation();
  const name = source.name;
  const text = useText(source);
  if (text.isPending) return <ListSkeleton label={t("common.loading")} rows={4} />;
  if (text.isError)
    return (
      <LoadError
        message={t("files.view.loadError")}
        retry={t("common.retry")}
        onRetry={() => void text.refetch()}
      />
    );
  if (viewer === "csv")
    return (
      <Suspense fallback={<ListSkeleton label={t("common.loading")} rows={6} />}>
        <CsvReader text={text.data} name={name} />
      </Suspense>
    );
  if (viewer === "markdown") return <MarkdownFile text={text.data} />;
  if (viewer === "svg") return <SvgView text={text.data} name={name} onError={onBroken} />;
  if (viewer === "html") return <HtmlView source={source} text={text.data} name={name} />;
  if (viewer === "json" || viewer === "code") {
    const ext = extensionOf(name);
    return (
      <div data-code>
        <CodeBlock
          lang={CODE_LANGUAGE[ext] ?? ext}
          code={viewer === "json" ? prettyJson(text.data) : text.data}
        />
      </div>
    );
  }
  return (
    <pre
      data-text
      className="overflow-x-auto rounded-xl bg-fill-1 px-4 py-3 font-mono text-footnote whitespace-pre-wrap break-words"
    >
      {text.data}
    </pre>
  );
}

/** A file the viewer reads as bytes: a PDF, a workbook or a Word document. */
function BytesReader({
  source,
  viewer,
  onBroken,
}: {
  source: FileSource;
  viewer: "pdf" | "xlsx" | "docx";
  onBroken: () => void;
}) {
  const { t } = useTranslation();
  const name = source.name;
  const bytes = useBytes(source);
  if (bytes.isPending) return <ListSkeleton label={t("common.loading")} rows={6} />;
  if (bytes.isError)
    return <ElsewhereNotice source={source}>{t("files.view.loadError")}</ElsewhereNotice>;
  return (
    <Suspense fallback={<ListSkeleton label={t("common.loading")} rows={6} />}>
      {viewer === "pdf" ? (
        <PdfReader bytes={bytes.data} onError={onBroken} />
      ) : viewer === "xlsx" ? (
        <XlsxReader bytes={bytes.data} name={name} onError={onBroken} />
      ) : (
        <DocxReader bytes={bytes.data} name={name} onError={onBroken} />
      )}
    </Suspense>
  );
}

/** A picture, a recording or a video, from the source's address or its bytes. */
function MediaReader({
  source,
  viewer,
  onBroken,
}: {
  source: FileSource;
  viewer: "image" | "audio" | "video";
  onBroken: () => void;
}) {
  const { t } = useTranslation();
  const { src, failed } = useSrc(source);
  const name = source.name;
  if (failed) return <ElsewhereNotice source={source}>{t("files.view.loadError")}</ElsewhereNotice>;
  if (!src) return <ListSkeleton label={t("common.loading")} rows={4} />;
  if (viewer === "image") return <ImageView src={src} name={name} onError={onBroken} />;
  if (viewer === "audio")
    return (
      <div className="rounded-xl bg-fill-1 p-4">
        {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- a file of the folder, not a page's media; none has captions */}
        <audio
          controls
          src={src}
          data-audio
          aria-label={name}
          onError={onBroken}
          className="w-full"
        />
      </div>
    );
  return (
    <div className="card overflow-hidden">
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- a file of the folder, not a page's media; none has captions */}
      <video
        controls
        src={src}
        data-video
        aria-label={name}
        onError={onBroken}
        className="max-h-[75dvh] w-full"
      />
    </div>
  );
}

/** A file shown by its kind, or the ways to open it elsewhere when it cannot be. */
export function FileContent({ source }: { source: FileSource }) {
  const { t } = useTranslation();
  const [broken, setBroken] = useState(false);
  const onBroken = useCallback(() => setBroken(true), []);
  const viewer = viewerOf(source.name);
  if (viewer === "other")
    return <ElsewhereNotice source={source}>{t("files.view.noPreview")}</ElsewhereNotice>;
  if ((source.size ?? 0) > VIEW_LIMIT[viewer])
    return <ElsewhereNotice source={source}>{t("files.view.tooLarge")}</ElsewhereNotice>;
  if (broken) return <ElsewhereNotice source={source}>{t("files.view.loadError")}</ElsewhereNotice>;
  if (viewer === "image" || viewer === "audio" || viewer === "video")
    return <MediaReader source={source} viewer={viewer} onBroken={onBroken} />;
  // A document's words can be copied; the box adds nothing to the layout.
  return (
    <div className="contents select-text">
      {viewer === "pdf" || viewer === "xlsx" || viewer === "docx" ? (
        <BytesReader source={source} viewer={viewer} onBroken={onBroken} />
      ) : (
        <TextReader source={source} viewer={viewer} onBroken={onBroken} />
      )}
    </div>
  );
}

/** A working-folder file shown by its kind, or the ways to open it elsewhere when it cannot be. */
export function Reader({ file }: { file: ListedFile }) {
  const source = useMemo(() => folderSource(file), [file]);
  return <FileContent source={source} />;
}
