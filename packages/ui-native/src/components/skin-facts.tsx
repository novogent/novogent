import { type ReactNode, useMemo, useState } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";

import { facePage } from "../face-page";

/** What the face engine knows about a skin: its main colour, and whether its eyes take another. */
export interface SkinFacts {
  color: string | null;
  eyes: boolean;
}

const PAGE = (skins: readonly string[]) =>
  facePage(`
say(JSON.stringify(${JSON.stringify(skins)}.map((skin) => [
  skin,
  { color: NgAvatar.skinColor(skin), eyes: NgAvatar.takesEyeColor(skin) },
])));
`);

let known: ReadonlyMap<string, SkinFacts> | null = null;

/**
 * The facts of every skin in `skins`, read once from the engine, which runs only in a web page.
 * `reader` is that page: the caller draws it, and it is gone once the facts are in.
 */
export function useSkinFacts(skins: readonly string[]): {
  facts: ReadonlyMap<string, SkinFacts> | null;
  failed: boolean;
  reader: ReactNode;
} {
  const [facts, setFacts] = useState(known);
  const [failed, setFailed] = useState(false);
  const source = useMemo(() => ({ html: PAGE(skins) }), [skins]);
  return {
    facts,
    failed,
    reader:
      facts || failed ? null : (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: "absolute", width: 1, height: 1, opacity: 0.01 }}
        >
          <WebView<object>
            source={source}
            originWhitelist={["about:*"]}
            onMessage={({ nativeEvent }) => {
              known = new Map(JSON.parse(nativeEvent.data) as [string, SkinFacts][]);
              setFacts(known);
            }}
            onError={() => setFailed(true)}
            onContentProcessDidTerminate={() => setFailed(true)}
            onRenderProcessGone={() => setFailed(true)}
          />
        </View>
      ),
  };
}
