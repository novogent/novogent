import type { SlidesView } from "@novogent/api/schemas/documents";
import type { PageFile } from "@novogent/api/schemas/files";
import {
  codeLanguage,
  type FileVersion,
  type FileViewer,
  nameOf,
  prettyJson,
  sameVersion,
  splitFrontMatter,
  unpacks,
  UPDATES_IN_PLACE,
  VIEW_LIMIT,
  usePointing,
  viewerOf,
} from "@novogent/core";
import { useOpenVersion } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Segmented } from "@novogent/ui/components/segmented";
import { cn } from "@novogent/ui/lib/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Expand, Maximize, Scan } from "lucide-react";
import {
  Fragment,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { CodeBlock, Markdown } from "@/components/chat/markdown";
import { Lightbox } from "@/components/lightbox";
import {
  CommentButton,
  CornerPins,
  MarkingContext,
  useFileMarks,
  type FileMarks,
  type MarkableFile,
} from "@/components/marks/marking";
import { usePictureMarks } from "@/components/marks/picture";
import { PointBar, PointButton, useShownPart } from "@/components/marks/pointing";
import { TimeMarks } from "@/components/marks/time";
import { MarkedText } from "@/components/marks/words";
import { PageFrame } from "@/components/page-frame";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { useFrameTheme } from "@/lib/page-frame";
import { useBlobUrl } from "@/lib/use-blob-url";
import { client } from "@/utils/orpc";

import {
  ActionPill,
  DownloadButton,
  OpenButtons,
  type ListedFile,
  UnpackButton,
} from "./file-actions";
import { fileUrl, readFile } from "./shared";
import { VersionLine } from "./version-line";

// The heavy readers load only when a file of their kind opens.
const PdfReader = lazy(() => import("./pdf-reader"));
const CsvReader = lazy(() => import("./csv-reader"));
const XlsxReader = lazy(() => import("./xlsx-reader"));
const DocxReader = lazy(() => import("./docx-reader"));
const SlidesReader = lazy(() => import("./slides-reader"));

/**
 * Where a reader takes a file from: the working folder through the server's file route, or a door
 * a chat's files are read through.
 */
export interface FileSource {
  name: string;
  /** Bytes, when known: a larger file than its viewer takes is not read. */
  size: number | null;
  /** Names the file's content in the query cache, read as text, bytes or a blob. */
  key: (as: "text" | "bytes" | "blob" | "page" | "slides") => readonly unknown[];
  read: (signal?: AbortSignal) => Promise<Blob>;
  /** A web page with its pictures put in and its styles compiled; null draws the page as written. */
  page: ((signal?: AbortSignal) => Promise<PageFile>) | null;
  /** A file of slides as the server draws them. */
  slides: (signal?: AbortSignal) => Promise<SlidesView>;
  /** An address a picture or a player loads itself; null reads the file through `read` first. */
  src: string | null;
  /** What it offers when it cannot show here: a download, and other apps to open it in. */
  elsewhere: ReactNode;
  /** The file as a comment on it names it; none for one a Bot could not find by that name. */
  mark?: MarkableFile;
}

/** A working-folder file as a reader's source; `at` (its last change) reads it again once it changed. */
function folderSource(file: ListedFile): FileSource {
  return {
    name: nameOf(file.path),
    size: file.size,
    key: (as) => ["files", as, file.path, file.at],
    read: async (signal) => (await readFile(file.path, signal)).blob(),
    page: (signal) => client.files.page({ path: file.path }, { signal }),
    slides: (signal) => client.files.slides({ path: file.path }, { signal }),
    src: `${fileUrl(file.path)}&v=${file.at ?? 0}`,
    elsewhere: (
      <>
        <DownloadButton path={file.path} primary />
        {unpacks({ folder: false, name: nameOf(file.path) }) ? (
          <UnpackButton path={file.path} />
        ) : null}
        <OpenButtons file={file} />
      </>
    ),
    mark: {
      file: { kind: "folder", path: file.path },
      name: nameOf(file.path),
      at: file.at,
      size: file.size,
    },
  };
}

/** What a file offers when it cannot show here: download it, or open it in another app. */
function ElsewhereNotice({
  source,
  marks = null,
  children,
}: {
  source: FileSource;
  /** The comments on a file that cannot be drawn, which are on the whole of it. */
  marks?: FileMarks | null;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="relative">
      <EmptyState
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {source.elsewhere}
            {marks ? (
              <CommentButton
                marks={marks}
                hint={t("files.marks.fileHint")}
                onPress={() => marks.add("", { kind: "file" })}
              />
            ) : null}
          </div>
        }
      >
        {children}
      </EmptyState>
      {marks ? <CornerPins marks={marks} list={marks.marks} /> : null}
    </div>
  );
}

function useText(source: FileSource) {
  return useQuery({
    queryKey: source.key("text"),
    queryFn: async ({ signal }) => (await source.read(signal)).text(),
    // The words stay while a newer version is read, and with them the place in them.
    placeholderData: keepPreviousData,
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
  const url = useBlobUrl(blob.data);
  return { src: source.src ?? url, failed: blob.isError };
}

interface PictureProps {
  src: string;
  name: string;
  marks: FileMarks | null;
  onError: () => void;
}

function ImageView({ src, name, marks, onError }: PictureProps) {
  const { t } = useTranslation();
  const [actual, setActual] = useState(false);
  const [full, setFull] = useState(false);
  const here = usePictureMarks(marks, name);
  const large = usePictureMarks(marks, name);
  return (
    <div className="flex flex-col gap-2">
      <div
        className={cn(
          "relative overflow-auto rounded-xl bg-fill-1 p-2",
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
        {here.overlay}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {here.button}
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
      <Lightbox open={full} onClose={() => setFull(false)} title={name} actions={large.button}>
        <img
          src={src}
          alt={name}
          data-lightbox-image
          className="max-h-full max-w-full object-contain"
        />
        {large.overlay}
      </Lightbox>
    </div>
  );
}

/**
 * A drawing (.svg) as a picture: in an image nothing of it runs and nothing loads. A data address,
 * because an object URL opened in a tab of its own would run the drawing's script as Novogent.
 */
function SvgView({ text, ...props }: Omit<PictureProps, "src"> & { text: string }) {
  const src = useMemo(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`, [text]);
  return <ImageView src={src} {...props} />;
}

/**
 * A web page of the working folder, drawn live like a reply's preview (ADR-025) with the pictures
 * it names put in and its styles compiled, or its code. A page that cannot be read that way is
 * drawn as written.
 */
function HtmlView({
  source,
  text,
  name,
  marks,
}: {
  source: FileSource;
  text: string;
  name: string;
  marks: FileMarks | null;
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const theme = useFrameTheme(box);
  const written = useMemo(() => ({ text, css: "" }), [text]);
  const whole = useQuery({
    queryKey: source.key("page"),
    queryFn: ({ signal }) => (source.page ?? (async () => written))(signal),
    enabled: source.page !== null,
    retry: false,
    meta: { ownErrorState: true },
  });
  const page = source.page === null || whole.isError ? written : whole.data;
  const drawn = theme &&
    page && { page: page.text, css: page.css, theme, title: name, surface: "page" as const };
  const [shown, setShown] = useState<"page" | "code">("page");
  const [full, setFull] = useState(false);
  const pointing = usePointing();
  useShownPart(pointing, marks);
  const asked = marks?.shown ?? null;
  // Words were marked in the page's code, so that is where they are shown; a part, in the page.
  useEffect(() => {
    if (asked?.mark.place.kind === "words") setShown("code");
    if (asked?.mark.place.kind === "part") setShown("page");
  }, [asked]);
  return (
    <div ref={box} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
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
        <span className="flex-1" />
        {marks && drawn && shown === "page" ? <PointButton pointing={pointing} /> : null}
        {marks && shown === "page" ? (
          <CommentButton
            marks={marks}
            hint={t("files.marks.fileHint")}
            onPress={() => marks.add("", { kind: "file" })}
          />
        ) : null}
        {shown === "page" && drawn ? (
          <ActionPill
            data-action="full-screen"
            icon={Expand}
            label={t("common.fullScreen")}
            onClick={() => setFull(true)}
          />
        ) : null}
      </div>
      {shown === "page" ? <PointBar pointing={pointing} marks={marks} /> : null}
      {shown === "code" ? (
        <MarkedText marks={marks} content="pre code" own={text}>
          <CodeBlock lang="html" code={text} />
        </MarkedText>
      ) : drawn ? (
        <div className="relative">
          <PageFrame
            {...drawn}
            marker={{ "data-html": true }}
            pointing={pointing}
            className="h-[min(75dvh,900px)] w-full rounded-xl border-0 bg-transparent ring-[0.5px] ring-line"
          />
          {marks ? <CornerPins marks={marks} list={marks.marks} /> : null}
        </div>
      ) : (
        <div
          role="status"
          aria-label={t("common.loading")}
          className="h-[min(75dvh,900px)] w-full animate-pulse rounded-xl bg-fill-1"
        />
      )}
      {drawn ? (
        <Lightbox
          open={full}
          onClose={() => setFull(false)}
          title={name}
          className="place-items-stretch px-0 pb-0"
        >
          <PageFrame {...drawn} className="size-full border-0 bg-transparent" />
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
  marks,
  onBroken,
}: {
  source: FileSource;
  viewer: FileViewer;
  marks: FileMarks | null;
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
        <CsvReader text={text.data} name={name} marks={marks} />
      </Suspense>
    );
  if (viewer === "markdown")
    return (
      <MarkedText marks={marks} own={null}>
        <MarkdownFile text={text.data} />
      </MarkedText>
    );
  if (viewer === "svg")
    return <SvgView text={text.data} name={name} marks={marks} onError={onBroken} />;
  if (viewer === "html")
    return <HtmlView source={source} text={text.data} name={name} marks={marks} />;
  if (viewer === "json" || viewer === "code")
    return (
      <MarkedText marks={marks} content="pre code" own={text.data}>
        <div data-code>
          <CodeBlock
            lang={codeLanguage(name)}
            code={viewer === "json" ? prettyJson(text.data) : text.data}
          />
        </div>
      </MarkedText>
    );
  return (
    <MarkedText marks={marks} own={text.data}>
      <pre
        data-text
        className="overflow-x-auto rounded-xl bg-fill-1 px-4 py-3 font-mono text-footnote whitespace-pre-wrap break-words"
      >
        {text.data}
      </pre>
    </MarkedText>
  );
}

/** A file the viewer reads as bytes: a PDF, a workbook or a Word document. */
function BytesReader({
  source,
  viewer,
  marks,
  onBroken,
}: {
  source: FileSource;
  viewer: "pdf" | "xlsx" | "docx";
  marks: FileMarks | null;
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
        <PdfReader bytes={bytes.data} marks={marks} onError={onBroken} />
      ) : viewer === "xlsx" ? (
        <XlsxReader bytes={bytes.data} name={name} marks={marks} onError={onBroken} />
      ) : (
        <DocxReader bytes={bytes.data} name={name} marks={marks} onError={onBroken} />
      )}
    </Suspense>
  );
}

/** A picture, a recording or a video, from the source's address or its bytes. */
function MediaReader({
  source,
  viewer,
  marks,
  onBroken,
}: {
  source: FileSource;
  viewer: "image" | "audio" | "video";
  marks: FileMarks | null;
  onBroken: () => void;
}) {
  const { t } = useTranslation();
  const audio = useRef<HTMLAudioElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const { src, failed } = useSrc(source);
  const name = source.name;
  if (failed) return <ElsewhereNotice source={source}>{t("files.view.loadError")}</ElsewhereNotice>;
  if (!src) return <ListSkeleton label={t("common.loading")} rows={4} />;
  if (viewer === "image")
    return <ImageView src={src} name={name} marks={marks} onError={onBroken} />;
  if (viewer === "audio")
    return (
      <div className="rounded-xl bg-fill-1 p-4">
        {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- a file of the folder, not a page's media; none has captions */}
        <audio
          ref={audio}
          controls
          src={src}
          data-audio
          aria-label={name}
          onError={onBroken}
          className="w-full"
        />
        {marks ? <TimeMarks media={audio} marks={marks} /> : null}
      </div>
    );
  return (
    <div>
      <div className="card overflow-hidden">
        {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- a file of the folder, not a page's media; none has captions */}
        <video
          ref={video}
          controls
          src={src}
          data-video
          aria-label={name}
          onError={onBroken}
          className="max-h-[75dvh] w-full"
        />
      </div>
      {marks ? <TimeMarks media={video} marks={marks} /> : null}
    </div>
  );
}

/** A file shown by its kind, or the ways to open it elsewhere when it cannot be. */
export function FileContent({ source }: { source: FileSource }) {
  const { t } = useTranslation();
  const [broken, setBroken] = useState(false);
  const onBroken = useCallback(() => setBroken(true), []);
  // Another version may open where this one did not.
  const content = JSON.stringify(source.key("blob"));
  useEffect(() => setBroken(false), [content]);
  const viewer = viewerOf(source.name);
  const marks = useFileMarks(source.mark ?? null);
  const elsewhere = (why: string) => (
    <ElsewhereNotice source={source} marks={marks}>
      {why}
    </ElsewhereNotice>
  );
  if (viewer === "other") return elsewhere(t("files.view.noPreview"));
  if ((source.size ?? 0) > VIEW_LIMIT[viewer]) return elsewhere(t("files.view.tooLarge"));
  if (broken) return elsewhere(t("files.view.loadError"));
  if (viewer === "slides")
    return (
      <div className="contents select-text">
        <Suspense fallback={<ListSkeleton label={t("common.loading")} rows={6} />}>
          <SlidesReader source={source} marks={marks} onBroken={onBroken} />
        </Suspense>
      </div>
    );
  if (viewer === "image" || viewer === "audio" || viewer === "video")
    return <MediaReader source={source} viewer={viewer} marks={marks} onBroken={onBroken} />;
  // A document's words can be copied; the box adds nothing to the layout.
  return (
    <div className="contents select-text">
      {viewer === "pdf" || viewer === "xlsx" || viewer === "docx" ? (
        <BytesReader source={source} viewer={viewer} marks={marks} onBroken={onBroken} />
      ) : (
        <TextReader source={source} viewer={viewer} marks={marks} onBroken={onBroken} />
      )}
    </div>
  );
}

/**
 * A working-folder file shown by its kind, or the ways to open it elsewhere when it cannot be. Text
 * takes a newer version in place; any other file, and one a person is commenting on, keeps the
 * version that shows until they ask for the newer one. `turns` grows when a Bot may have changed it.
 */
export function Reader({ file, turns }: { file: ListedFile; turns?: number }) {
  const quotes = useContext(MarkingContext)?.quotes;
  const marked = (quotes ?? []).flatMap(({ mark }) =>
    mark?.file.kind === "folder" && mark.file.path === file.path && mark.version.at !== null
      ? [mark.version]
      : [],
  );
  const on = (shown: FileVersion) => marked.some((version) => sameVersion(version, shown));
  const version = useOpenVersion({ kind: "folder", path: file.path }, file, {
    inPlace: UPDATES_IN_PLACE.has(viewerOf(file.path)),
    heldBy: on,
    turns,
  });
  const { at, size } = version.shown;
  const source = useMemo(() => folderSource({ path: file.path, at, size }), [file.path, at, size]);
  return (
    <>
      <VersionLine
        version={version}
        older={marked.some((each) => !sameVersion(each, version.shown))}
      />
      <FileContent source={source} />
    </>
  );
}
