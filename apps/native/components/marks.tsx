import { hueHex, inkOn } from "@novogent/tokens";
import { Text } from "@novogent/ui-native/components/text";
import { Image, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { ScopedTheme } from "uniwind";

import { Mark } from "@/components/mark";

const initial = (name: string) => (/[\p{L}\p{N}]/u.exec(name)?.[0] ?? "?").toLocaleUpperCase();

const SVG = /^data:image\/svg\+xml(;base64)?,/;

/** A picture kept as a data address, which may be a drawing the phone's image view cannot read. */
function Picture({ src, size, fit }: { src: string; size: number; fit: "cover" | "contain" }) {
  const drawing = SVG.exec(src);
  if (drawing) {
    const text = src.slice(drawing[0].length);
    return (
      <SvgXml xml={drawing[1] ? atob(text) : decodeURIComponent(text)} width={size} height={size} />
    );
  }
  return <Image source={{ uri: src }} resizeMode={fit} style={{ width: size, height: size }} />;
}

const decoration = {
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

/** The workspace's logo on its colour, or Novogent's mark while it has none. */
export function WorkspaceMark({
  look,
  size,
}: {
  look: { hue: number | null; colour: string | null; logo: string | null } | null;
  size: number;
}) {
  const colour = look?.colour ?? (look?.hue == null ? null : hueHex(look.hue));
  return (
    <View
      {...decoration}
      style={{ width: size, height: size, ...(colour ? { backgroundColor: colour } : {}) }}
      className={`items-center justify-center overflow-hidden rounded-lg ${colour ? "" : "bg-fill-3"}`}
    >
      {look?.logo ? (
        <Picture src={look.logo} size={size} fit="contain" />
      ) : (
        // The ink that reads on the workspace's own colour, whatever the theme.
        <ScopedTheme theme={colour && inkOn(colour) === "dark" ? "light" : "dark"}>
          <Mark size={size * 0.55} />
        </ScopedTheme>
      )}
    </View>
  );
}

/** A person's picture, or the first letter of their name on a quiet disc. */
export function PersonMark({
  name,
  picture,
  size,
}: {
  name: string;
  picture: string | null;
  size: number;
}) {
  return (
    <View
      {...decoration}
      style={{ width: size, height: size }}
      className="items-center justify-center overflow-hidden rounded-full bg-fill-2"
    >
      {picture ? (
        <Picture src={picture} size={size} fit="cover" />
      ) : (
        <Text size={size < 32 ? "caption" : "subhead"} strong maxFontSizeMultiplier={1.2}>
          {initial(name)}
        </Text>
      )}
    </View>
  );
}
