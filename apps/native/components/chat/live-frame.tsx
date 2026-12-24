import { PREVIEW_PROMPT_MAX } from "@novogent/api/schemas/chat";
import type { DrawnPage, PageFindings } from "@novogent/api/schemas/pages";
import {
  frameAck,
  frameFonts,
  pageDocument,
  pageWidth,
  readFrameMessage,
  type FrameAck,
  type FrameTheme,
  type PageFontFace,
} from "@novogent/core";
import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { FRAME_COLORS, PAGE_FONTS, pageFonts, type PageFontFamily } from "@novogent/tokens/page";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { loadFrameFonts } from "@novogent/ui-native/frame-code";
import { Maximize2 } from "lucide-react-native";
import {
  type ReactNode,
  type Ref,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  Alert,
  Platform,
  type StyleProp,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import { WebView } from "react-native-webview";
import { useCSSVariable, useUniwind } from "uniwind";

import { Lightbox } from "@/components/lightbox";
import { openLink } from "@/lib/browser";
import { useSession } from "@/lib/session";

/** How long a press in a frame counts, as in every browser engine (5 s), and a little more. */
const PRESS_MS = 5_200;
/** A page's message can arrive before the phone reports the press that caused it. */
const LATE_PRESS_MS = 150;
/** A page that keeps ending its own process is left ended. */
const RESTARTS = 2;
const BLANK = "about:blank";

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** What a frame's owner can do with it. */
export interface IsolatedFrameHandle {
  /** Hands the page a message, which it hears as a `message` event with a JSON string. */
  post: (message: unknown) => void;
  /**
   * Whether the person pressed inside the frame just now. A screen reader presses without a touch
   * the phone can see, so there the person is asked: `title`, with `what` the page wants to do.
   */
  pressed: (what: string, title?: string) => Promise<boolean>;
}

/** What a frame inside a page may load on its own; anything else is an address for the phone. */
const IN_FRAME = /^(?:https?|about|blob|data):/;

/**
 * The one web view that draws what the app did not write: a Bot's page, a company app, a formula.
 * It has no part of the app or of the person's session (ADR-025, ADR-028). A page from `html` has
 * an opaque origin; every frame keeps no cookies, storage or cache, reads no file, and never leaves
 * the page it started with. A link opens outside it, and only on a press.
 */
export function IsolatedFrame({
  html,
  origin,
  uri,
  headers,
  onMessage,
  onLoad,
  onError,
  title,
  scrolls = true,
  hidden = false,
  style = { flex: 1 },
  testID,
  ref,
}: {
  /** The page itself, or `uri` for one the workspace's server serves. */
  html?: string;
  /**
   * The origin `html` is drawn as, for a page of Novogent's own that holds a sandboxed frame (a
   * company app's, `appCarrier`). That page's policy says what its frame may show.
   */
  origin?: string;
  uri?: string;
  /** What the first request of `uri` carries; no later request of the page gets it. */
  headers?: Record<string, string>;
  /** Each message the page posts, unread: check it before anything follows from it. */
  onMessage?: (data: string) => void;
  onLoad?: () => void;
  /** The page did not load, kept ending its process, or tried to become another page. */
  onError?: () => void;
  /** The frame's accessible name. */
  title: string;
  /** Whether the page itself scrolls; one that is as tall as its content leaves it to the chat. */
  scrolls?: boolean;
  /** Drawn only to be measured: nothing sees or presses it. */
  hidden?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  ref?: Ref<IsolatedFrameHandle>;
}) {
  const { t } = useTranslation();
  const { workspace } = useSession();
  const { fontScale } = useWindowDimensions();
  // The library's default type argument leaves the component without props.
  const view = useRef<WebView<object>>(null);
  const press = useRef(0);
  const [round, setRound] = useState(0);
  const [left, setLeft] = useState(false);
  const source = useMemo(
    () => (uri === undefined ? { html: html ?? "", baseUrl: origin } : { uri, headers }),
    [html, origin, uri, headers],
  );

  const isPressed = useCallback(
    async (what: string, title = t("phone.cards.frameAsks")): Promise<boolean> => {
      if (Date.now() - press.current > PRESS_MS) await pause(LATE_PRESS_MS);
      if (Date.now() - press.current <= PRESS_MS) return true;
      if (!(await AccessibilityInfo.isScreenReaderEnabled())) return false;
      return new Promise((resolve) =>
        Alert.alert(
          title,
          what,
          [
            { text: t("asks.notNow"), style: "cancel", onPress: () => resolve(false) },
            { text: t("phone.cards.frameYes"), onPress: () => resolve(true) },
          ],
          { onDismiss: () => resolve(false) },
        ),
      );
    },
    [t],
  );
  useImperativeHandle(
    ref,
    () => ({
      post: (message) => view.current?.postMessage(JSON.stringify(message)),
      pressed: isPressed,
    }),
    [isPressed],
  );

  /** The page the frame started with, or another place in it. */
  const isOwn = (address: string) =>
    uri === undefined
      ? address === BLANK ||
        address.startsWith(`${BLANK}#`) ||
        address === "about:srcdoc" ||
        (origin !== undefined && (address === origin || address === `${origin}/`))
      : address === uri || address.startsWith(`${uri}#`);
  const follow = (address: string) =>
    void isPressed(address, t("phone.cards.frameOpens")).then((pressed) =>
      pressed ? openLink(address, workspace.origin) : false,
    );
  const restart = () => (round < RESTARTS ? setRound(round + 1) : onError?.());

  if (left) return <View style={style} />;
  return (
    <View
      testID={testID}
      style={style}
      pointerEvents={hidden ? "none" : "auto"}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
      onTouchEnd={() => {
        press.current = Date.now();
      }}
    >
      <WebView<object>
        key={round}
        ref={view}
        source={source}
        accessibilityLabel={title}
        style={{ flex: 1, backgroundColor: "transparent" }}
        incognito
        cacheEnabled={false}
        sharedCookiesEnabled={false}
        thirdPartyCookiesEnabled={false}
        domStorageEnabled={false}
        saveFormDataDisabled
        allowFileAccess={false}
        allowFileAccessFromFileURLs={false}
        allowUniversalAccessFromFileURLs={false}
        geolocationEnabled={false}
        mediaCapturePermissionGrantType="deny"
        webviewDebuggingEnabled={false}
        allowsLinkPreview={false}
        allowsBackForwardNavigationGestures={false}
        javaScriptCanOpenWindowsAutomatically={false}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction
        // The library hands an address outside this list to the phone without a press, so every
        // address passes here and the next line decides alone.
        originWhitelist={["*"]}
        onShouldStartLoadWithRequest={({ url, isTopFrame }) => {
          if (isOwn(url)) return true;
          const inFrame = origin !== undefined && !isTopFrame;
          if (inFrame && IN_FRAME.test(url)) return true;
          if (isTopFrame || inFrame) follow(url);
          return false;
        }}
        onOpenWindow={({ nativeEvent }) => follow(nativeEvent.targetUrl)}
        // Android goes on by itself when the answer above comes late.
        onLoadStart={({ nativeEvent }) => {
          const { url } = nativeEvent;
          // Android names a page drawn as an origin by its own text.
          if (url === "" || isOwn(url) || (origin !== undefined && url.startsWith("data:"))) return;
          view.current?.stopLoading();
          setLeft(true);
          onError?.();
        }}
        onLoad={onLoad}
        onError={onError}
        renderError={() => <View />}
        onMessage={({ nativeEvent }) => onMessage?.(nativeEvent.data)}
        onContentProcessDidTerminate={restart}
        onRenderProcessGone={restart}
        textZoom={Math.round(fontScale * 100)}
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        scrollEnabled={scrolls}
        nestedScrollEnabled={scrolls}
        overScrollMode="never"
        bounces={false}
      />
    </View>
  );
}

/** The style that sizes a page's text by the phone's setting; Android's web view does it itself. */
export function useTextSizeCss(): string {
  const { fontScale } = useWindowDimensions();
  return Platform.OS === "ios"
    ? `html{-webkit-text-size-adjust:${Math.round(fontScale * 100)}%}`
    : "";
}

/**
 * What keeps a page to what it holds: nothing loads, connects or submits outside it. It stands
 * before the page's own first tag, so no script of the page runs without it.
 */
export const OFFLINE =
  `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'unsafe-inline' ` +
  `'unsafe-eval' 'wasm-unsafe-eval' data: blob:; connect-src data: blob:; frame-src 'none'; ` +
  `object-src 'none'; form-action 'none'; base-uri 'none'">`;
/** A page from a Bot's file reads the web; it submits nothing and holds no other page. */
const ONLINE =
  `<!doctype html><meta http-equiv="Content-Security-Policy" content="frame-src 'none'; ` +
  `object-src 'none'; form-action 'none'; base-uri 'none'">`;
/** Hermes lets a widget send one prompt a second. */
const SEND_GAP_MS = 1000;

/** Hands a page's prompt to its Bot as a turn with no message of the person shown. */
export type FrameSend = (prompt: string) => Promise<void>;

const COLOR_NAMES = Object.keys(FRAME_COLORS);
const COLOR_TOKENS = Object.values(FRAME_COLORS).map((token) => token.replace("--ng-", "--color-"));

/** The app's theme as a frame's page takes it, the same object until it changes. */
export function useFrameTheme(): FrameTheme {
  const { theme } = useUniwind();
  const values = useCSSVariable(COLOR_TOKENS);
  const key = JSON.stringify({
    scheme: theme === "dark" ? "dark" : "light",
    colors: Object.fromEntries(COLOR_NAMES.map((name, index) => [name, String(values[index])])),
  });
  return useMemo(() => JSON.parse(key) as FrameTheme, [key]);
}

/** Tells one frame's messages from another's. The page can read it, so it is no secret. */
const randomToken = () =>
  Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10)).join("");

/** The files of `families`, as addresses that hold them: only text reaches a web view. */
export async function pageFontFaces(families: PageFontFamily[]): Promise<PageFontFace[]> {
  const files = await loadFrameFonts();
  return families.flatMap((family) => {
    const weight = PAGE_FONTS.find((font) => font.family === family)?.weight ?? "400";
    return (files[family] ?? []).map(({ data, unicodeRange }) => ({
      family,
      weight,
      unicodeRange,
      bytes: `url(data:font/woff2;base64,${data})`,
    }));
  });
}

/**
 * A page a Bot wrote, drawn live in a closed frame, and the bridge between the two: it hands the
 * page its fonts and carries the page's height, its prompts and its faults out. Without `onSend`,
 * or without a press inside it just before them, the page's prompts answer undelivered.
 */
export function LiveFrame({
  page,
  css,
  title,
  surface,
  data = null,
  onSend = null,
  onHeight,
  onFindings,
  offline = false,
  hidden,
  scrolls,
  style,
  testID,
}: {
  page: string;
  /** The page's Tailwind classes and icons, as the server compiled them. */
  css: string;
  /** The frame's accessible name. */
  title: string;
  surface: "card" | "page";
  data?: unknown;
  onSend?: FrameSend | null;
  onHeight?: (height: number) => void;
  onFindings?: (findings: PageFindings) => void;
  /** The page gets no network: it draws somebody's data and was not written by who reads it. */
  offline?: boolean;
  /** Drawn only to be measured: nothing sees or presses it. */
  hidden?: boolean;
  scrolls?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const theme = useFrameTheme();
  const textSize = useTextSizeCss();
  const frame = useRef<IsolatedFrameHandle>(null);
  const [token] = useState(randomToken);
  const lastSend = useRef(0);
  const checks = onFindings !== undefined;
  const html = useMemo(
    () =>
      (offline ? OFFLINE : ONLINE) +
      pageDocument({
        page,
        css: css + textSize,
        theme,
        surface,
        host: { token, maxLength: PREVIEW_PROMPT_MAX, checks },
        locale,
        data,
      }),
    [page, css, textSize, theme, surface, token, checks, locale, data, offline],
  );

  const reply = (id: number, ack: FrameAck) => frame.current?.post(frameAck(token, id, ack));
  const deliver = async (id: number, prompt: string) => {
    if (!onSend || !(await frame.current?.pressed(prompt, t("phone.cards.frameSends"))))
      return reply(id, { ok: false, error: "undelivered" });
    if (!prompt) return reply(id, { ok: false, error: "invalid" });
    if (prompt.length > PREVIEW_PROMPT_MAX)
      return reply(id, { ok: false, error: "too_long", maxLength: PREVIEW_PROMPT_MAX });
    const wait = lastSend.current + SEND_GAP_MS - Date.now();
    if (wait > 0) return reply(id, { ok: false, error: "throttled", retryAfterMs: wait });
    lastSend.current = Date.now();
    onSend(prompt).then(
      () => reply(id, { ok: true }),
      () => reply(id, { ok: false, error: "undelivered" }),
    );
  };
  const onMessage = (text: string) => {
    const message = readFrameMessage(text);
    if (!message || message.token !== token) return;
    switch (message.type) {
      case "novogent:ready":
        void pageFontFaces(pageFonts(page)).then((fonts) =>
          frame.current?.post(frameFonts(token, fonts)),
        );
        return;
      case "novogent:height":
        onHeight?.(Math.ceil(message.height));
        return;
      case "novogent:check":
        onFindings?.(message.findings);
        return;
      case "novogent:send":
        void deliver(message.id, message.prompt.trim());
    }
  };
  return (
    <IsolatedFrame
      ref={frame}
      html={html}
      onMessage={onMessage}
      title={title}
      hidden={hidden}
      scrolls={scrolls}
      style={style}
      testID={testID}
    />
  );
}

const MIN_HEIGHT = 64;
const MAX_HEIGHT = 1200;
const MAX_WIDTH = 960;

/**
 * A Bot's page drawn live in a reply: a card that follows the app's theme and its content's
 * height, no wider than the page asks, with `window.novogent.data`, under a caption with the way to
 * full screen. Without `onSend` (outside a Bot's chat) its prompts answer undelivered.
 */
export function LiveFramePage({
  marker,
  page,
  css,
  title,
  caption,
  data = null,
  start,
  onSend,
  drawn = null,
}: {
  /** What the page shows: a preview's file or a view's name. */
  marker: { "data-preview": string } | { "data-view": string };
  page: string;
  css: string;
  title: string;
  caption: ReactNode;
  data?: unknown;
  start: number;
  onSend: FrameSend | null;
  /** The Bot whose reply this is and the page it drew, so the Bot hears of the page's faults. */
  drawn?: { botId: string; page: DrawnPage } | null;
}) {
  const { t } = useTranslation();
  const { client } = useApi();
  const [height, setHeight] = useState(start);
  const [full, setFull] = useState(false);
  // A view's page draws other people's replies, so what it reads there has no way out.
  const offline = "data-view" in marker;
  const shared = { page, css, title, data, onSend, offline, surface: "card" } as const;
  const width = pageWidth(page);
  const onFindings = (findings: PageFindings) => {
    if (!drawn || findings.problems.length === 0) return;
    // Nobody waits for the note; one the server could not take comes again with the next drawing.
    client.pages.drawn({ ...drawn, findings }).catch(() => undefined);
  };
  return (
    <View
      testID={offline ? "live-view" : "live-preview"}
      style={{ width: width ?? MAX_WIDTH, maxWidth: "100%" }}
      className="gap-1"
    >
      <View className="overflow-hidden rounded-3xl">
        <LiveFrame
          {...shared}
          onHeight={(measured) => setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, measured)))}
          onFindings={drawn ? onFindings : undefined}
          scrolls={height === MAX_HEIGHT}
          style={{ height }}
        />
      </View>
      <View className="flex-row items-center justify-between gap-2">
        <Text size="caption" tone="ink-2" numberOfLines={1} className="flex-1">
          {caption}
        </Text>
        <Button
          testID="live-full"
          variant="quiet"
          size="sm"
          icon={Maximize2}
          onPress={() => setFull(true)}
        >
          {t("common.fullScreen")}
        </Button>
      </View>
      <Lightbox open={full} onClose={() => setFull(false)} title={title} zooms={false}>
        <LiveFrame
          {...shared}
          style={{ flex: 1, width: "100%", maxWidth: width ?? undefined, alignSelf: "center" }}
        />
      </Lightbox>
    </View>
  );
}

/** The card a live page will stand in while it is read. */
export function LiveFramePlaceholder({ label, height }: { label: string; height: number }) {
  return (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      style={{ width: MAX_WIDTH, maxWidth: "100%", height }}
      className="rounded-3xl bg-fill-1"
    />
  );
}
