import { qrCode } from "@novogent/core";
import { useApi } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Text } from "@novogent/ui-native/components/text";
import { shareAsync } from "expo-sharing";
import { RotateCw, Share } from "lucide-react-native";
import { type ComponentRef, type ReactNode, type Ref, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { ScopedTheme, useCSSVariable } from "uniwind";

import { givenFile, removeTemporary } from "@/lib/temporary-files";

const QUIET = 2;

/** The code's own picture, which a phone's camera reads: dark on light in both themes. */
type Drawing = ComponentRef<typeof Svg>;

/** A QR code with a small quiet zone. `dimmed` shows an expired code. */
export function QrCode({
  value,
  size,
  dimmed = false,
  ref,
}: {
  value: string;
  size: number;
  dimmed?: boolean;
  ref?: Ref<Drawing>;
}) {
  return (
    <ScopedTheme theme="light">
      <Code value={value} size={size} dimmed={dimmed} ref={ref} />
    </ScopedTheme>
  );
}

function Code({
  value,
  size,
  dimmed,
  ref,
}: {
  value: string;
  size: number;
  dimmed: boolean;
  ref?: Ref<Drawing>;
}) {
  const { t } = useTranslation();
  const [ground, ink] = useCSSVariable(["--color-elevated", "--color-ink"]);
  const code = useMemo(() => qrCode(value), [value]);
  const box = code.size + QUIET * 2;
  return (
    <View
      testID="qr-code"
      accessible
      accessibilityRole="image"
      accessibilityLabel={t("messaging.code.qr")}
      className={`overflow-hidden rounded-xl ${dimmed ? "opacity-20" : ""}`}
    >
      <Svg ref={ref} width={size} height={size} viewBox={`${-QUIET} ${-QUIET} ${box} ${box}`}>
        <Rect x={-QUIET} y={-QUIET} width={box} height={box} fill={String(ground)} />
        <Path d={code.path} fill={String(ink)} />
      </Svg>
    </View>
  );
}

/**
 * A setup's code in its frame, as every screen that links a messaging app shows it: the code, or
 * `face` with a getting-ready line until there is one, and over an expired code the button that
 * gets a new one. `share` offers the code as a picture, to scan it from another screen; a code that
 * signs somebody in to Novogent leaves it out.
 */
export function CodeFrame({
  qr,
  size,
  expired,
  face,
  onNewCode,
  share = false,
}: {
  qr: string | null;
  size: number;
  expired: boolean;
  face: ReactNode;
  onNewCode: () => void;
  share?: boolean;
}) {
  const { t } = useTranslation();
  const drawing = useRef<Drawing>(null);
  return (
    <View className="items-center gap-3">
      <View className="rounded-3xl border border-line-strong bg-elevated p-2">
        {qr ? (
          <QrCode ref={drawing} value={qr} size={size} dimmed={expired} />
        ) : (
          <View style={{ width: size, height: size }} className="items-center justify-center gap-3">
            {face}
            {expired ? null : (
              <Text
                size="footnote"
                tone="ink-2"
                accessibilityLiveRegion="polite"
                className="text-center"
              >
                {t("messaging.code.gettingReady")}
              </Text>
            )}
          </View>
        )}
        {expired ? (
          <View className="absolute inset-0 items-center justify-center">
            <Button testID="new-code" variant="primary" icon={RotateCw} onPress={onNewCode}>
              {t("messaging.code.newCode")}
            </Button>
          </View>
        ) : null}
      </View>
      {share && qr && !expired ? (
        <ShareCode
          read={() =>
            new Promise((resolve, reject) => {
              if (drawing.current) drawing.current.toDataURL(resolve);
              else reject(new Error("the code is not drawn"));
            })
          }
        />
      ) : null}
    </View>
  );
}

/** Hands the code's picture to the phone's share sheet, which also saves it. */
function ShareCode({ read }: { read: () => Promise<string> }) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const [busy, setBusy] = useState(false);
  const share = async () => {
    setBusy(true);
    let uri: string | null = null;
    try {
      const picture = await read();
      const file = await givenFile(`${t("phone.abilities.codeName")}.png`, async (place) =>
        place.write(picture.replace(/\s/g, ""), { encoding: "base64" }),
      );
      uri = file.uri;
      await shareAsync(uri, {
        dialogTitle: t("phone.abilities.shareCode"),
        mimeType: "image/png",
      });
    } catch {
      if (uri) removeTemporary(uri);
      tell({ tone: "error", text: t("phone.abilities.shareFailed") });
    }
    setBusy(false);
  };
  return (
    <Button testID="share-code" size="sm" icon={Share} busy={busy} onPress={() => void share()}>
      {t("phone.abilities.shareCode")}
    </Button>
  );
}
