import { MOST_GROWTH } from "@novogent/ui-native/large-text";
import { useTranslation } from "@novogent/i18n";
import { readColor } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Slider } from "@novogent/ui-native/components/slider";
import { Text } from "@novogent/ui-native/components/text";
import { useState } from "react";
import { TextInput, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { useCSSVariable } from "uniwind";

interface Hsv {
  hue: number;
  saturation: number;
  brightness: number;
}

const toHex = ({ hue, saturation, brightness }: Hsv): string => {
  const [s, v] = [saturation / 100, brightness / 100];
  const channel = (offset: number) => {
    const at = (offset + hue / 60) % 6;
    const part = v - v * s * Math.max(0, Math.min(at, 4 - at, 1));
    return Math.round(part * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`;
};

const channels = (hex: string) =>
  [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];

const toHsv = (hex: string): Hsv => {
  const [r, g, b] = channels(hex);
  const top = Math.max(r, g, b);
  const spread = top - Math.min(r, g, b);
  const turn =
    spread === 0
      ? 0
      : top === r
        ? (g - b) / spread
        : top === g
          ? (b - r) / spread + 2
          : (r - g) / spread + 4;
  return {
    hue: Math.round(turn * 60 + 360) % 360,
    saturation: top === 0 ? 0 : Math.round((spread / top) * 100),
    brightness: Math.round((top / 255) * 100),
  };
};

const SLICES = 48;

/** Colours around a disc, each flowing into the next and the last into the first. */
export function ColourWheel({
  colours,
  size,
}: {
  /** `#rrggbb` or `rgb(r, g, b)`. */
  colours: readonly string[];
  size: number;
}) {
  const around = colours.map((colour) => channels(readColor(colour) ?? colour));
  const slices = Array.from({ length: SLICES }, (_, slice) => {
    const place = (slice / SLICES) * around.length;
    const from = around[Math.floor(place)];
    const to = around[(Math.floor(place) + 1) % around.length];
    const mixed = from?.map((part, index) =>
      Math.round(part + ((to?.[index] ?? part) - part) * (place % 1)),
    );
    // A hair past its end, so no line shows between two slices.
    const [start, end] = [slice, slice + 1.1].map((at) => (at / SLICES) * 2 * Math.PI);
    const point = (angle = 0) => `${50 + 50 * Math.sin(angle)} ${50 - 50 * Math.cos(angle)}`;
    return {
      d: `M50 50L${point(start)}A50 50 0 0 1 ${point(end)}Z`,
      fill: `#${(mixed ?? [0, 0, 0]).map((part) => part.toString(16).padStart(2, "0")).join("")}`,
    };
  });
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {slices.map((slice) => (
        <Path key={slice.d} {...slice} />
      ))}
    </Svg>
  );
}

/** The pure hues in the order they stand around a wheel. */
const HUES = [0, 60, 120, 180, 240, 300].map((hue) =>
  toHex({ hue, saturation: 80, brightness: 90 }),
);

/**
 * A colour of one's own: picked with three sliders on a sheet, or typed as hex or rgb, which takes
 * effect when the field is left. `colour` is the `#rrggbb` the picker opens on, and `chosen` says it
 * is the one in use, which the field then shows.
 */
export function ColourEntry({
  colour,
  chosen,
  onPick,
}: {
  colour: string;
  chosen: boolean;
  onPick: (colour: string) => void;
}) {
  const { t } = useTranslation();
  const [placeholder, selection] = useCSSVariable(["--color-ink-3", "--color-focus-ring"]);
  const shown = chosen ? colour : "";
  const [text, setText] = useState(shown);
  const [synced, setSynced] = useState(shown);
  const [invalid, setInvalid] = useState(false);
  const [mixing, setMixing] = useState<Hsv | null>(null);
  // A colour picked elsewhere (the sliders, a swatch) replaces what the field holds.
  if (shown !== synced) {
    setSynced(shown);
    setText(shown);
  }

  const commit = () => {
    if (!text.trim()) {
      setInvalid(false);
      setText(shown);
      return;
    }
    const read = readColor(text);
    setInvalid(read === null);
    if (read === null) return;
    setText(read);
    if (read !== shown) onPick(read);
  };
  const slider = (part: keyof Hsv, max: number) =>
    mixing ? (
      <Slider
        testID={`colour-${part}`}
        label={t(`phone.settings.colour.${part}`)}
        min={0}
        max={max}
        format={(value) => (part === "hue" ? `${value}°` : String(value))}
        value={mixing[part]}
        onChange={(value) => setMixing({ ...mixing, [part]: value })}
      />
    ) : null;

  return (
    <View className="gap-1.5">
      <View className="flex-row items-center gap-2">
        <Pressable
          testID="colour-picker"
          accessibilityLabel={t("common.colour.system")}
          onPress={() => setMixing(toHsv(readColor(colour) ?? colour))}
          className={`size-control-md items-center justify-center rounded-full ${chosen ? "border-2 border-accent" : ""}`}
        >
          <ColourWheel colours={chosen ? [colour] : HUES} size={32} />
        </Pressable>
        <TextInput
          maxFontSizeMultiplier={MOST_GROWTH}
          testID="colour-text"
          value={text}
          onChangeText={(next) => {
            setText(next);
            setInvalid(false);
          }}
          onBlur={commit}
          onSubmitEditing={commit}
          returnKeyType="done"
          accessibilityLabel={t("common.colour.label")}
          placeholder={t("common.colour.placeholder")}
          placeholderTextColor={String(placeholder)}
          selectionColor={String(selection)}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          spellCheck={false}
          className={`min-h-control-md flex-1 rounded-full border bg-fill-1 px-4 py-2 font-regular text-subhead text-ink ${invalid ? "border-danger" : "border-transparent"}`}
        />
      </View>
      {invalid ? (
        <Text
          size="footnote"
          tone="danger"
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          className="px-4"
        >
          {t("common.colour.invalid")}
        </Text>
      ) : null}
      <Sheet
        open={mixing !== null}
        onClose={() => setMixing(null)}
        title={t("phone.settings.colour.title")}
        footer={
          <Button
            testID="colour-done"
            variant="primary"
            size="lg"
            onPress={() => {
              if (mixing) onPick(toHex(mixing));
              setInvalid(false);
              setMixing(null);
            }}
          >
            {t("phone.settings.colour.use")}
          </Button>
        }
      >
        <View className="gap-2 px-5 pb-2">
          <View className="items-center py-3">
            <Svg width={72} height={72} viewBox="0 0 100 100">
              <Circle cx={50} cy={50} r={50} fill={mixing ? toHex(mixing) : colour} />
            </Svg>
          </View>
          {slider("hue", 359)}
          {slider("saturation", 100)}
          {slider("brightness", 100)}
        </View>
      </Sheet>
    </View>
  );
}
