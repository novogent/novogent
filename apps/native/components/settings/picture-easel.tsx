import { isPicture, type PictureSize } from "@novogent/api/schemas/picture";
import { useEffectEvent, useRef } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";

/** A picture to make: the file as a data address, how it fills the square, and how large that is. */
export interface PictureJob {
  source: string;
  fit: "cover" | "contain";
  size: PictureSize;
}

// The phone writes no WebP itself, so a page does what the web app's canvas does. It answers with
// each encoding in turn and the app keeps the first the server takes.
const PAGE = {
  html: `<!doctype html><meta charset="utf-8"><body><script>
const say = (answer) => window.ReactNativeWebView.postMessage(JSON.stringify(answer));
window.make = async (source, fit, side) => {
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = side;
    const context = canvas.getContext("2d");
    context.imageSmoothingQuality = "high";
    const scale = side / Math[fit === "cover" ? "min" : "max"](width, height);
    const [w, h] = [width * scale, height * scale];
    context.drawImage(image, (side - w) / 2, (side - h) / 2, w, h);
    say([["image/webp", 0.9], ["image/png"], ["image/jpeg", 0.85]].flatMap(([type, quality]) => {
      const picture = canvas.toDataURL(type, quality);
      return picture.startsWith("data:" + type + ";") ? [picture] : [];
    }));
  } catch {
    say([]);
  }
};
say("ready");
</script>`,
};

/** Makes the square picture the server takes out of `job`, or null out of a file that is none. */
export function PictureEasel({
  job,
  onDone,
}: {
  job: PictureJob;
  onDone: (picture: string | null) => void;
}) {
  const view = useRef<WebView<object>>(null);
  const hear = useEffectEvent((data: string) => {
    const answer = JSON.parse(data) as "ready" | string[];
    if (answer === "ready") {
      const given = [job.source, job.fit, job.size.side].map((part) => JSON.stringify(part));
      view.current?.injectJavaScript(`make(${given.join(",")});true;`);
      return;
    }
    onDone(answer.find((picture) => isPicture(picture, job.size)) ?? null);
  });
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: "absolute", width: 1, height: 1, opacity: 0.01 }}
    >
      <WebView<object>
        ref={view}
        source={PAGE}
        originWhitelist={["about:*"]}
        onMessage={({ nativeEvent }) => hear(nativeEvent.data)}
        onContentProcessDidTerminate={() => onDone(null)}
        onRenderProcessGone={() => onDone(null)}
      />
    </View>
  );
}
