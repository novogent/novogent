import { useMemo } from "react";
import { View } from "react-native";

import { Markdown } from "./markdown";
import { PreviewProvider, usePreviewChat } from "./preview-card";

/** How tall a result stands inside its card, in points. */
const TALL = 208;
const SHORT = 112;

/**
 * The top of a routine's result as the Bot wrote it, its views, pages and widgets drawn, inside a
 * card that opens the whole of it: a result that fits shows whole and its links work; a longer one
 * is cut at the card's height and takes no press of its own.
 */
export function ResultPeek({
  text,
  at,
  cut,
  onCut,
  short = false,
}: {
  text: string;
  /** When the result was written, so its views draw as they stood then. */
  at: number | null;
  /** Whether the result runs past the card, as `onCut` last said. */
  cut: boolean;
  onCut: (cut: boolean) => void;
  /** Less of it, where the Bot's review follows. */
  short?: boolean;
}) {
  const chat = usePreviewChat();
  // A cut page's own look at its texts finds nothing under them, so the Bot would hear of faults
  // the page does not have.
  const quiet = useMemo(() => chat && { ...chat, reports: false }, [chat]);
  const most = short ? SHORT : TALL;
  return (
    <View
      testID={cut ? "result-cut" : "result-whole"}
      pointerEvents={cut ? "none" : "auto"}
      style={{ maxHeight: most }}
      className="overflow-hidden"
    >
      {/* Out of the box's height, so it measures the whole result. */}
      <View
        style={{ flexShrink: 0 }}
        onLayout={(event) => onCut(event.nativeEvent.layout.height > most + 1)}
      >
        <PreviewProvider value={quiet}>
          <Markdown text={text} at={at} />
        </PreviewProvider>
      </View>
    </View>
  );
}
