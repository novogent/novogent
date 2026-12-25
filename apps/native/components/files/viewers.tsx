import type { PageFile } from "@novogent/api/schemas/files";
import {
  codeLanguage,
  errorCode,
  type FileViewer,
  nameOf,
  prettyJson,
  splitFrontMatter,
  VIEW_LIMIT,
  viewerOf,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import type { ReadFile } from "@novogent/ui-native/file-readers";
import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { Expand } from "lucide-react-native";
import { type ReactNode, useCallback, useMemo, useState } from "react";
import { Platform, Pressable, useWindowDimensions, View } from "react-native";
import { WebView } from "react-native-webview";

import { LiveFrame } from "@/components/chat/live-frame";
import { CodeBlock, Markdown, MONO } from "@/components/chat/markdown";
import { Lightbox } from "@/components/lightbox";
import { openLink } from "@/lib/browser";
import { useSession } from "@/lib/session";
import { openedFile, removeTemporary, useOpenedRound } from "@/lib/temporary-files";

import { CsvReader } from "./csv-reader";
import { DownloadButton, type ListedFile, OpenButtons } from "./file-actions";
import { AudioReader, VideoReader } from "./players";
import { ReaderFrame } from "./reader-frame";
import { type FileBytes, fileUrl, type Save, saveBlob, saveFolderFile } from "./shared";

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
  read: (signal?: AbortSignal) => Promise<FileBytes>;
  /** Brings the file to the phone's storage without holding it in memory, where the server can. */
  save?: Save;
  /** A web page with its pictures put in and its styles compiled; null draws the page as written. */
  page: ((signal?: AbortSignal) => Promise<PageFile>) | null;
  /** The server's address a picture or a player loads itself; null brings the file first. */
  src: string | null;
  /** What it offers when it cannot show here: the share sheet, and other apps to open it in. */
  elsewhere: ReactNode;
}

/** A working-folder file as a reader's source; `at` (its last change) reads it again once it changed. */
function useFolderSource(file: ListedFile): FileSource {
  const session = useSession();
  return {
    name: nameOf(file.path),
    size: file.size,
    key: (as) => ["files", as, file.path, file.at],
    read: async (signal) => {
      const response = await fetch(fileUrl(session, file.path), {
        headers: session.headers(),
        signal,
      });
      if (!response.ok) throw Object.assign(new Error("read failed"), { status: response.status });
      return response.blob();
    },
    save: saveFolderFile(session, file.path),
    page: (signal) => session.client.files.page({ path: file.path }, { signal }),
    src: `${fileUrl(session, file.path)}&v=${file.at ?? 0}`,
    elsewhere: (
      <>
        <DownloadButton path={file.path} primary />
        <OpenButtons file={file} />
      </>
    ),
  };
}

/** What a file offers when it cannot show here: share it, or open it in another app. */
function ElsewhereNotice({ source, children }: { source: FileSource; children: string }) {
  return (
    <EmptyState
      title={children}
      action={<View className="flex-row flex-wrap justify-center gap-2">{source.elsewhere}</View>}
    />
  );
}

/** Why a file did not open, in the person's words. */
function useReadProblem(): (error: unknown) => string {
  const { t } = useTranslation();
  return (error) =>
    errorCode(error) === "FORBIDDEN" ? t("phone.files.refused") : t("files.view.loadError");
}

const onto = (source: FileSource) => source.save ?? saveBlob(source.read);

/** The file's words. The copy they are read from goes at once. */
function useText(source: FileSource) {
  return useQuery({
    queryKey: source.key("text"),
    queryFn: async ({ signal }) => {
      const file = await openedFile(source.name, (to) => onto(source)(to, signal));
      try {
        return await file.text();
      } finally {
        removeTemporary(file.uri);
      }
    },
    staleTime: Number.POSITIVE_INFINITY,
    meta: { ownErrorState: true },
  });
}

/** The address of the file on this phone, read again once the opened files were emptied. */
export function useOnPhone(source: FileSource, enabled = true) {
  const round = useOpenedRound();
  return useQuery({
    queryKey: [...source.key("blob"), "phone", round],
    queryFn: async ({ signal }) =>
      (await openedFile(source.name, (to) => onto(source)(to, signal))).uri,
    staleTime: Number.POSITIVE_INFINITY,
    enabled,
    meta: { ownErrorState: true },
  });
}

/** What a viewer shows in, at most three quarters of the screen, so the page scrolls beside it. */
const useStage = () => useWindowDimensions().height * 0.7;

function FullScreen({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Button testID="full-screen" size="sm" icon={Expand} onPress={onPress}>
      {t("common.fullScreen")}
    </Button>
  );
}

function ImageView({
  source,
  name,
  onError,
}: {
  source: { uri: string; headers?: Record<string, string> };
  name: string;
  onError: () => void;
}) {
  const { t } = useTranslation();
  const stage = useStage();
  const [full, setFull] = useState(false);
  const [ratio, setRatio] = useState(4 / 3);
  // What came through the session stays in memory; the picture library keeps no copy of it.
  const shared = { source, cachePolicy: "memory", contentFit: "contain" } as const;
  return (
    <>
      <Pressable
        testID="image"
        accessibilityRole="imagebutton"
        accessibilityLabel={name}
        accessibilityHint={t("common.fullScreen")}
        onPress={() => setFull(true)}
        className="overflow-hidden rounded-xl bg-fill-1 p-2"
      >
        <Image
          {...shared}
          onLoad={({ source: { width, height } }) => {
            if (width > 0 && height > 0) setRatio(width / height);
          }}
          onError={onError}
          style={{ width: "100%", aspectRatio: ratio, maxHeight: stage }}
        />
      </Pressable>
      <Lightbox open={full} onClose={() => setFull(false)} title={name}>
        <Image
          {...shared}
          accessible
          accessibilityLabel={name}
          style={{ width: "100%", height: "100%" }}
        />
      </Lightbox>
    </>
  );
}

/**
 * A web page of the working folder, drawn live like a reply's preview (ADR-025) with the pictures
 * it names put in and its styles compiled, or its code. A page that cannot be read that way is
 * drawn as written.
 */
function HtmlView({ source, text }: { source: FileSource; text: string }) {
  const { t } = useTranslation();
  const stage = useStage();
  const whole = useQuery({
    queryKey: source.key("page"),
    queryFn: ({ signal }) => source.page?.(signal) ?? null,
    enabled: source.page !== null,
    retry: false,
    meta: { ownErrorState: true },
  });
  const page =
    source.page === null || whole.isError ? { text, css: "" } : (whole.data ?? undefined);
  const drawn = page
    ? { page: page.text, css: page.css, title: source.name, surface: "page" as const }
    : null;
  const [shown, setShown] = useState<"page" | "code">("page");
  const [full, setFull] = useState(false);
  return (
    <View className="gap-3">
      <Segmented
        look="view"
        surface="ground"
        legend={t("files.view.showAs")}
        value={shown}
        options={[
          { value: "page", label: t("files.view.rendered") },
          { value: "code", label: t("files.view.source") },
        ]}
        onChange={setShown}
      />
      {shown === "code" ? (
        <CodeBlock lang="html" code={text} />
      ) : drawn ? (
        <>
          <View style={{ height: stage }} className="overflow-hidden rounded-xl border border-line">
            <LiveFrame {...drawn} testID="html" style={{ flex: 1 }} />
          </View>
          <View className="items-end">
            <FullScreen onPress={() => setFull(true)} />
          </View>
          <Lightbox open={full} onClose={() => setFull(false)} title={source.name} zooms={false}>
            <LiveFrame {...drawn} style={{ flex: 1 }} />
          </Lightbox>
        </>
      ) : (
        <ListSkeleton rows={6} />
      )}
    </View>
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
    <View testID="markdown" className="gap-4 rounded-xl bg-elevated px-4 py-4 shadow-card">
      {front?.fields?.length ? (
        <View
          accessibilityLabel={t("files.view.frontMatter")}
          className="gap-1.5 rounded-lg bg-fill-1 px-4 py-3"
        >
          {front.fields.map((field) => (
            <View key={field.name} accessible>
              <Text size="footnote" tone="ink-2">
                {field.name}
              </Text>
              <Text size="subhead" selectable>
                {field.value}
              </Text>
            </View>
          ))}
        </View>
      ) : front && front.fields === null ? (
        <CodeBlock lang="yaml" code={front.yaml} />
      ) : null}
      <Markdown text={body} />
    </View>
  );
}

/** Text longer than this is drawn in parts as it scrolls: one block of it would hold the phone up. */
const LONG_TEXT = 40_000;
const PART_LINES = 60;

function PlainText({ text }: { text: string }) {
  const stage = useStage();
  const parts = useMemo(() => {
    if (text.length <= LONG_TEXT) return [text];
    const lines = text.split("\n");
    return Array.from({ length: Math.ceil(lines.length / PART_LINES) }, (_, index) =>
      lines.slice(index * PART_LINES, (index + 1) * PART_LINES).join("\n"),
    );
  }, [text]);
  if (parts.length === 1)
    return (
      <View testID="text" className="rounded-xl bg-elevated px-4 py-3 shadow-card">
        <Text size="footnote" selectable style={MONO}>
          {text}
        </Text>
      </View>
    );
  return (
    <View
      testID="text"
      style={{ height: stage }}
      className="rounded-xl bg-elevated px-4 py-3 shadow-card"
    >
      <FlashList
        data={parts}
        nestedScrollEnabled
        keyExtractor={(_, index) => String(index)}
        renderItem={({ item }) => (
          <Text size="footnote" selectable style={MONO}>
            {item}
          </Text>
        )}
      />
    </View>
  );
}

function TextReader({ source, viewer }: { source: FileSource; viewer: FileViewer }) {
  const problem = useReadProblem();
  const text = useText(source);
  if (text.isPending) return <ListSkeleton rows={4} />;
  if (text.isError)
    return <LoadError message={problem(text.error)} onRetry={() => void text.refetch()} />;
  if (viewer === "csv") return <CsvReader text={text.data} name={source.name} />;
  if (viewer === "markdown") return <MarkdownFile text={text.data} />;
  if (viewer === "html") return <HtmlView source={source} text={text.data} />;
  if ((viewer === "json" || viewer === "code") && text.data.length <= LONG_TEXT)
    return (
      <CodeBlock
        lang={codeLanguage(source.name)}
        code={viewer === "json" ? prettyJson(text.data) : text.data}
      />
    );
  return <PlainText text={viewer === "json" ? prettyJson(text.data) : text.data} />;
}

/**
 * A PDF, a workbook or a Word document as the iPhone's own reader draws it, from its copy on the
 * phone: no script runs in it, and a link in it opens as any link does.
 */
function DocumentFrame({
  uri,
  name,
  onBroken,
}: {
  uri: string;
  name: string;
  onBroken: () => void;
}) {
  const { workspace } = useSession();
  return (
    <WebView
      testID="document"
      accessibilityLabel={name}
      source={{ uri }}
      // The library opens an address outside this list on its own, so the next line decides alone.
      originWhitelist={["*"]}
      allowingReadAccessToURL={uri}
      incognito
      javaScriptEnabled={false}
      domStorageEnabled={false}
      sharedCookiesEnabled={false}
      onShouldStartLoadWithRequest={({ url }) => {
        if (url.split("#", 1)[0] === uri) return true;
        if (/^(https?|mailto|tel):/i.test(url)) void openLink(url, workspace.origin);
        return false;
      }}
      onError={onBroken}
      style={{ flex: 1, backgroundColor: "transparent" }}
    />
  );
}

/** A file read as bytes: by the iPhone itself, or by the web's readers where the system has none. */
function BytesReader({
  source,
  kind,
  onBroken,
}: {
  source: FileSource;
  kind: ReadFile;
  onBroken: () => void;
}) {
  const stage = useStage();
  const problem = useReadProblem();
  const file = useOnPhone(source);
  const [full, setFull] = useState(false);
  if (file.isPending) return <ListSkeleton rows={6} />;
  if (file.isError) return <ElsewhereNotice source={source}>{problem(file.error)}</ElsewhereNotice>;
  const shared = { uri: file.data, name: source.name, onBroken };
  const frame =
    Platform.OS === "ios" ? (
      <DocumentFrame {...shared} />
    ) : (
      <ReaderFrame key={file.data} kind={kind} {...shared} />
    );
  return (
    <View className="gap-2">
      <View
        style={{ height: stage }}
        className="overflow-hidden rounded-xl bg-elevated shadow-card"
      >
        {frame}
      </View>
      <View className="items-end">
        <FullScreen onPress={() => setFull(true)} />
      </View>
      <Lightbox open={full} onClose={() => setFull(false)} title={source.name} zooms={false}>
        {frame}
      </Lightbox>
    </View>
  );
}

/**
 * A picture, a recording or a video, from the server's address or its copy on the phone. A drawing
 * (.svg) is a picture too: the picture library draws its shapes and runs nothing of it.
 */
function MediaReader({
  source,
  viewer,
  onBroken,
}: {
  source: FileSource;
  viewer: "image" | "svg" | "audio" | "video";
  onBroken: () => void;
}) {
  const session = useSession();
  const problem = useReadProblem();
  const streams = source.src !== null && viewer !== "svg";
  const file = useOnPhone(source, !streams);
  const { name } = source;
  if (!streams && file.isError)
    return <ElsewhereNotice source={source}>{problem(file.error)}</ElsewhereNotice>;
  const from =
    streams && source.src !== null
      ? { uri: source.src, headers: session.headers() }
      : file.data
        ? { uri: file.data }
        : null;
  if (!from) return <ListSkeleton rows={4} />;
  if (viewer === "audio") return <AudioReader source={from} name={name} onBroken={onBroken} />;
  if (viewer === "video") return <VideoReader source={from} name={name} onBroken={onBroken} />;
  return <ImageView source={from} name={name} onError={onBroken} />;
}

/** A file shown by its kind, or the ways to open it elsewhere when it cannot be. */
export function FileContent({ source }: { source: FileSource }) {
  const { t } = useTranslation();
  const [broken, setBroken] = useState(false);
  const onBroken = useCallback(() => setBroken(true), []);
  const viewer = viewerOf(source.name);
  // The server draws slides; this app has no reader for them yet.
  if (viewer === "other" || viewer === "slides")
    return <ElsewhereNotice source={source}>{t("files.view.noPreview")}</ElsewhereNotice>;
  if ((source.size ?? 0) > VIEW_LIMIT[viewer])
    return <ElsewhereNotice source={source}>{t("files.view.tooLarge")}</ElsewhereNotice>;
  if (broken) return <ElsewhereNotice source={source}>{t("files.view.loadError")}</ElsewhereNotice>;
  if (viewer === "image" || viewer === "svg" || viewer === "audio" || viewer === "video")
    return <MediaReader source={source} viewer={viewer} onBroken={onBroken} />;
  if (viewer === "pdf" || viewer === "xlsx" || viewer === "docx")
    return <BytesReader source={source} kind={viewer} onBroken={onBroken} />;
  return <TextReader source={source} viewer={viewer} />;
}

/** A working-folder file shown by its kind, or the ways to open it elsewhere when it cannot be. */
export function Reader({ file }: { file: ListedFile }) {
  return <FileContent source={useFolderSource(file)} />;
}
