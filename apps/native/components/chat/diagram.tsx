import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Text } from "@novogent/ui-native/components/text";
import { loadDiagram } from "@novogent/ui-native/frame-code";
import { Check, Code, Copy, Workflow } from "lucide-react-native";
import { memo, useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { useCSSVariable, useUniwind } from "uniwind";

import { Lightbox } from "@/components/lightbox";

import { IsolatedFrame, OFFLINE } from "./live-frame";
import { MONO } from "./markdown";
import { useCopy } from "./use-copy";

interface Picture {
  /** An SVG document, shown as a picture so nothing in it runs or loads. */
  src: string;
  width: number;
  height: number;
  /** The diagram's own accessible title, when it has one. */
  title: string | null;
}

/** A streaming reply's diagram is drawn once its source has been still this long. */
const SETTLE_MS = 300;

/** What each source came to in each theme, so a reply that scrolls back is not drawn again. */
const pictures = new Map<string, Picture | null>();
const KEEP = 100;

const COLOURS = {
  ink: "--color-ink",
  muted: "--color-ink-2",
  accent: "--color-accent",
  soft: "--color-accent-soft",
  line: "--color-line-strong",
  surface: "--color-sunken",
} as const;
const COLOUR_NAMES = Object.keys(COLOURS);
const SERIES = Array.from({ length: 8 }, (_, index) => `--color-data-${index + 1}`);
const COLOUR_TOKENS = [...Object.values(COLOURS), ...SERIES];

/** JSON a script can hold: nothing in it can close the script. */
const inScript = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/** A page that draws one diagram with Mermaid and answers with its picture, or that it could not. */
function drawingPage(code: string, source: string, colours: string): string {
  return (
    `${OFFLINE}<meta charset="utf-8"><body><script>(async()=>{` +
    `const say=(answer)=>window.ReactNativeWebView.postMessage(JSON.stringify(answer));try{` +
    `const packed=Uint8Array.from(atob("${code}"),(byte)=>byte.charCodeAt(0));` +
    `const script=document.createElement("script");script.textContent=await new Response(` +
    `new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"))).text();` +
    `document.head.append(script);const given=${colours};` +
    `const surface=NgDraw.hexColour(given.surface),hex=(colour)=>NgDraw.hexColour(colour,surface);` +
    `say(await NgDraw.drawDiagram(${inScript(source)},{ink:hex(given.ink),muted:hex(given.muted),` +
    `accent:hex(given.accent),soft:hex(given.soft),line:hex(given.line),` +
    `series:given.series.map(hex),surface,dark:given.dark}))}catch{say(null)}})();</script>`
  );
}

/** A page that holds the picture alone; `closer` lets two fingers bring it closer. */
const picturePage = (src: string, closer: boolean): string =>
  `${OFFLINE}<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1` +
  `${closer ? ",maximum-scale=8,user-scalable=yes" : ""}">` +
  `<style>html,body{margin:0;background:transparent${closer ? ";height:100%" : ""}}` +
  `img{display:block;width:100%;height:${closer ? "100%;object-fit:contain" : "auto"}}</style>` +
  `<img alt="" src="${src}">`;

function readPicture(data: string): Picture | null {
  try {
    const answer = JSON.parse(data) as Partial<Picture> | null;
    const { src, width, height, title } = answer ?? {};
    if (typeof src !== "string" || !/^data:image\/svg\+xml[^"<>]*$/.test(src)) return null;
    if (typeof width !== "number" || typeof height !== "number") return null;
    if (!(width > 0) || !(height > 0)) return null;
    return { src, width, height, title: typeof title === "string" ? title : null };
  } catch {
    return null;
  }
}

/** The theme's colours as the drawing page takes them, the same text until they change. */
function useColours(): string {
  const { theme } = useUniwind();
  const values = useCSSVariable(COLOUR_TOKENS).map(String);
  return JSON.stringify({
    ...Object.fromEntries(COLOUR_NAMES.map((name, index) => [name, values[index]])),
    series: values.slice(COLOUR_NAMES.length),
    dark: theme === "dark",
  });
}

/**
 * A Mermaid diagram from a reply, drawn as a picture in the app's colours, with its source a press
 * away; pressed, it fills the screen, where fingers bring it closer. While the source is still
 * arriving or cannot be drawn, the source shows as code.
 */
export const DiagramView = memo(function DiagramView({ source }: { source: string }) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  const colours = useColours();
  const key = `${colours}\n${source}`;
  const [settled, setSettled] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [drawn, setDrawn] = useState<{ key: string; picture: Picture | null } | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [full, setFull] = useState(false);
  const [room, setRoom] = useState(0);
  const known = drawn?.key === key ? drawn.picture : pictures.get(key);

  useEffect(() => {
    if (pictures.has(key)) return;
    let live = true;
    const timer = setTimeout(() => {
      setSettled(key);
      loadDiagram().then(
        (loaded) => live && setCode(loaded),
        () => undefined,
      );
    }, SETTLE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key]);

  const drawing = useMemo(
    () =>
      known === undefined && settled === key && code ? drawingPage(code, source, colours) : null,
    [known, settled, key, code, source, colours],
  );
  const arrive = (data: string) => {
    const picture = readPicture(data);
    if (pictures.size >= KEEP) pictures.clear();
    pictures.set(key, picture);
    setDrawn({ key, picture });
  };
  const alt = known?.title ?? t("chat.diagram.alt");
  const scale = known && room > 0 ? Math.min(1, room / known.width) : 0;

  return (
    <View
      testID={known ? "diagram-drawn" : "diagram-source"}
      className="overflow-hidden rounded-xl border border-line-strong bg-sunken"
    >
      <View className="min-h-11 flex-row flex-wrap items-center justify-between gap-x-2 ps-4 pe-1">
        <View className="flex-row items-center gap-1.5">
          <Icon icon={Workflow} size={14} tone="ink-2" />
          <Text size="caption" tone="ink-2">
            {t("chat.diagram.label")}
          </Text>
        </View>
        <View className="flex-row items-center">
          {known ? (
            <Button
              variant="quiet"
              size="sm"
              icon={Code}
              accessibilityState={{ selected: showSource }}
              onPress={() => setShowSource((shown) => !shown)}
            >
              {t("chat.diagram.source")}
            </Button>
          ) : null}
          <Button
            variant="quiet"
            size="sm"
            icon={copied ? Check : Copy}
            accessibilityLabel={t(copied ? "chat.code.copied" : "chat.diagram.copy")}
            onPress={() => void copy(source)}
          >
            {t(copied ? "chat.code.copied" : "chat.actions.copy")}
          </Button>
        </View>
      </View>
      {known && !showSource ? (
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel={alt}
          accessibilityHint={t("common.fullScreen")}
          onPress={() => setFull(true)}
          className="px-4 pb-4"
        >
          <View
            pointerEvents="none"
            onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.width)}
            className="items-center"
          >
            {scale > 0 ? (
              <IsolatedFrame
                html={picturePage(known.src, false)}
                title={alt}
                scrolls={false}
                style={{ width: known.width * scale, height: known.height * scale }}
              />
            ) : null}
          </View>
        </Pressable>
      ) : (
        <Text size="footnote" style={MONO} className="px-4 pt-0.5 pb-3.5">
          {source}
        </Text>
      )}
      {drawing ? (
        <IsolatedFrame
          key={key}
          html={drawing}
          title={t("chat.diagram.label")}
          hidden
          onMessage={arrive}
          // On the screen and all but clear: a page that is never drawn may not be laid out.
          style={{ position: "absolute", width: 400, height: 300, opacity: 0.01 }}
        />
      ) : null}
      {known ? (
        <Lightbox open={full} onClose={() => setFull(false)} title={alt} zooms={false}>
          <IsolatedFrame html={picturePage(known.src, true)} title={alt} style={{ flex: 1 }} />
        </Lightbox>
      ) : null}
    </View>
  );
});
