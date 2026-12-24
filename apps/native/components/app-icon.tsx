import { useMemo } from "react";
import { SvgXml } from "react-native-svg";
import { useCSSVariable } from "uniwind";

const DATA = "data:image/svg+xml,";

/** An icon a person or a Bot chose, for a company app or a topic, from the drawing its server sends. */
export function AppIcon({
  mask,
  size = 20,
  color = "--color-ink-2",
}: {
  mask: string;
  size?: number;
  /** The token it is drawn in. */
  color?: string;
}) {
  const ink = String(useCSSVariable(color));
  const xml = useMemo(
    () => (mask.startsWith(DATA) ? decodeURIComponent(mask.slice(DATA.length)) : null),
    [mask],
  );
  return xml ? <SvgXml xml={xml} width={size} height={size} color={ink} stroke={ink} /> : null;
}
