import { useTextScale } from "@novogent/ui-native/large-text";
import { Text } from "@novogent/ui-native/components/text";
import { loadMath } from "@novogent/ui-native/frame-code";
import { memo, useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { useCSSVariable } from "uniwind";

import { useGround } from "./ground";
import { IsolatedFrame, OFFLINE, useTextSizeCss } from "./live-frame";
import { MONO } from "./markdown";

type ToMarkup = Awaited<ReturnType<typeof loadMath>>;

// KaTeX loads the first time a reply has maths. Each formula's markup and size are kept, so a reply
// that streams or scrolls back stands still.
let loading: Promise<ToMarkup> | null = null;
const written = new Map<string, string | null>();
const sizes = new Map<string, Size>();
const KEEP = 500;

/** A drawn formula in points; `depth` is how much of it hangs under the line of text. */
interface Size {
  width: number;
  height: number;
  depth: number;
}

function write(toMarkup: ToMarkup, key: string, tex: string, display: boolean): string | null {
  if (written.size >= KEEP) {
    written.clear();
    sizes.clear();
  }
  const markup = toMarkup(tex, display);
  written.set(key, markup);
  return markup;
}

/** Reports the formula's own size, whatever the frame's is. */
const MEASURE =
  `<script>(()=>{const box=document.getElementById("math"),foot=document.getElementById("foot");` +
  `const say=()=>{const a=box.getBoundingClientRect(),b=foot.getBoundingClientRect();` +
  `window.ReactNativeWebView.postMessage(JSON.stringify([Math.ceil(a.width),Math.ceil(a.height),` +
  `Math.max(0,Math.round(a.bottom-b.bottom))]))};new ResizeObserver(say).observe(box);` +
  `addEventListener("load",say)})();</script>`;

function mathPage(markup: string, size: number, color: string, css: string): string {
  return (
    `${OFFLINE}<meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<style>html,body{margin:0;background:transparent;overflow:hidden}` +
    `#math{display:inline-block;white-space:nowrap;color:${color};font:${size}px system-ui,sans-serif}` +
    `#foot{display:inline-block;width:0;height:0}math{margin:0}${css}</style>` +
    `<div id="math">${markup}<span id="foot"></span></div>${MEASURE}`
  );
}

function readSize(data: string): Size | null {
  try {
    const [width, height, depth] = JSON.parse(data) as unknown[];
    return typeof width === "number" && typeof height === "number" && typeof depth === "number"
      ? { width: Math.min(width, 4000), height: Math.min(height, 2000), depth }
      : null;
  } catch {
    return null;
  }
}

/** The size of body text, which a formula on its own line is a little larger than. */
const BODY = 16;

/**
 * A formula from a reply, drawn as MathML by the closed frame, which a screen reader hears as the
 * TeX. Until KaTeX loads, and when it cannot read the TeX, the TeX shows as written. In a line of
 * text it is a small view of its own, as React Native draws one.
 */
export const MathView = memo(function MathView({
  tex,
  display,
}: {
  tex: string;
  display: boolean;
}) {
  const ground = useGround();
  const fontScale = useTextScale();
  const color = String(
    useCSSVariable(ground.icon === "accent-ink" ? "--color-accent-ink" : "--color-ink"),
  );
  const css = useTextSizeCss();
  const key = `${display ? "d" : "i"}:${tex}`;
  const sizeKey = `${fontScale}:${key}`;
  const [markup, setMarkup] = useState(() => written.get(key));
  const [size, setSize] = useState(() => sizes.get(sizeKey));
  useEffect(() => {
    let live = true;
    const take = (next: string | null | undefined) => live && setMarkup(next);
    if (written.has(key)) take(written.get(key));
    else {
      loading ??= loadMath();
      void loading.then(
        (toMarkup) => take(write(toMarkup, key, tex, display)),
        () => undefined,
      );
    }
    return () => {
      live = false;
    };
  }, [key, tex, display]);
  const html = useMemo(
    // KaTeX writes this markup from the TeX itself, with trust off; no text a Bot wrote passes into
    // it as markup.
    () => (markup ? mathPage(markup, display ? BODY * 1.1 : BODY, color, css) : null),
    [markup, display, color, css],
  );

  if (!html)
    return display ? (
      <View className={`rounded-xl px-4 py-3 ${ground.fill}`}>
        <Text size="footnote" style={MONO} className={ground.text}>
          {tex}
        </Text>
      </View>
    ) : (
      <Text style={MONO} className={ground.code}>
        {tex}
      </Text>
    );

  // Until it is measured it takes about the room its TeX would.
  const shown = size ?? {
    width: Math.min(280, tex.length * 8 + 8) * fontScale,
    height: (display ? 48 : 22) * fontScale,
    depth: 0,
  };
  const frame = (
    <IsolatedFrame
      html={html}
      title={tex}
      scrolls={false}
      onMessage={(data) => {
        const next = readSize(data);
        if (!next) return;
        sizes.set(sizeKey, next);
        setSize((last) =>
          last?.width === next.width && last.height === next.height ? last : next,
        );
      }}
      style={{ width: shown.width, height: shown.height, opacity: size ? 1 : 0 }}
    />
  );
  return display ? (
    <ScrollView
      horizontal
      nestedScrollEnabled
      accessible
      accessibilityLabel={tex}
      contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingVertical: 4 }}
      style={{ alignSelf: "stretch" }}
    >
      {frame}
    </ScrollView>
  ) : (
    <View
      accessible
      accessibilityLabel={tex}
      pointerEvents="none"
      style={{
        width: shown.width,
        height: shown.height,
        transform: [{ translateY: shown.depth }],
      }}
    >
      {frame}
    </View>
  );
});
