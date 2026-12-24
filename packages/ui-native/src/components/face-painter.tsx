import type { AvatarLook } from "@novogent/avatar";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";

import { facePage } from "../face-page";

// A look in a skin is too rich for the still drawing, and a web view for each small face would be
// too much. One hidden page paints each look once and every face of that look shows the picture.

const PAGE = facePage(`
window.paint = async (key, look, closed) => {
  try {
    const blob = await (await fetch(await NgAvatar.pictureOf(look, { closed }))).blob();
    const reader = new FileReader();
    reader.onload = () => say(JSON.stringify({ key, uri: reader.result }));
    reader.readAsDataURL(blob);
  } catch (error) {
    say(JSON.stringify({ key, uri: null }));
  }
};
say("ready");
`);

interface Studio {
  /** Address of each painted picture; null for one that could not be painted. */
  readonly painted: ReadonlyMap<string, string | null>;
  readonly wanted: ReadonlyMap<string, { look: AvatarLook; closed: boolean }>;
}

// Replaced and never changed in place, so that a face draws again when its picture arrives.
let studio: Studio = { painted: new Map(), wanted: new Map() };
const listeners = new Set<() => void>();

const change = (next: Studio) => {
  studio = next;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const useStudio = () => useSyncExternalStore(subscribe, () => studio);

function want(key: string, look: AvatarLook, closed: boolean) {
  if (studio.painted.has(key) || studio.wanted.has(key)) return;
  change({ ...studio, wanted: new Map(studio.wanted).set(key, { look, closed }) });
}

function arrive(key: string, uri: string | null) {
  const wanted = new Map(studio.wanted);
  wanted.delete(key);
  change({ painted: new Map(studio.painted).set(key, uri), wanted });
}

/** The picture of a look at rest once it is painted, for `look`s that wear a skin. */
export function usePaintedFace(look: AvatarLook, closed: boolean): string | null {
  const { painted } = useStudio();
  const { shape, tune, skin, eyeColor, eyeStyle, antenna } = look;
  const key = skin && JSON.stringify([shape, tune, skin, eyeColor, eyeStyle, antenna, closed]);
  useEffect(() => {
    if (key) want(key, look, closed);
  }, [key, look, closed]);
  return key ? (painted.get(key) ?? null) : null;
}

/** The page that paints; the app's root holds one, and it exists only while a picture is wanted. */
export function FacePainter() {
  const { wanted } = useStudio();
  return wanted.size > 0 ? <Easel wanted={wanted} /> : null;
}

function Easel({ wanted }: { wanted: Studio["wanted"] }) {
  const view = useRef<WebView<object>>(null);
  const asked = useRef(new Set<string>());
  const [ready, setReady] = useState(false);
  const source = useMemo(() => ({ html: PAGE }), []);

  useEffect(() => {
    if (!ready) return;
    for (const [key, { look, closed }] of wanted) {
      if (asked.current.has(key)) continue;
      asked.current.add(key);
      const given = [key, look, closed].map((part) => JSON.stringify(part)).join(",");
      view.current?.injectJavaScript(`paint(${given});true;`);
    }
  }, [ready, wanted]);

  const again = () => {
    asked.current.clear();
    setReady(false);
    view.current?.reload();
  };

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      // On the screen and all but clear: a page that is never drawn gets no frames to paint in.
      style={{ position: "absolute", width: 1, height: 1, opacity: 0.01 }}
    >
      <WebView<object>
        ref={view}
        source={source}
        originWhitelist={["about:*"]}
        onMessage={({ nativeEvent }) => {
          if (nativeEvent.data === "ready") {
            setReady(true);
            return;
          }
          const { key, uri } = JSON.parse(nativeEvent.data) as { key: string; uri: string | null };
          arrive(key, uri);
        }}
        onContentProcessDidTerminate={again}
        onRenderProcessGone={again}
      />
    </View>
  );
}
