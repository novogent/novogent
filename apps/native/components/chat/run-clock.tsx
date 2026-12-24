import { runFace } from "@novogent/core";
import Svg, { Circle, Path } from "react-native-svg";
import { useCSSVariable } from "uniwind";

const QUARTERS = [0, 90, 180, 270];
/** Around the rim, whose radius is 18. */
const RIM = 2 * Math.PI * 18;

/**
 * A run on a small clock: the hands stand at its end, and its colour fills the rim over the minutes
 * it took, all the way round from an hour. Decorative: the words beside it say the times.
 */
export function RunClock({
  from,
  to,
  color,
  size = 38,
}: {
  /** Null when the start isn't known: the rim stays bare. */
  from: number | null;
  to: number;
  color?: string;
  size?: number;
}) {
  const [ink, quiet, fill] = useCSSVariable(["--color-ink", "--color-ink-3", "--color-fill-2"]).map(
    String,
  );
  const { hour, minute, ran } = runFace(from, to);
  const turn = (degrees: number) => `rotate(${degrees.toFixed(1)} 20 20)`;
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      strokeLinecap="round"
      accessible={false}
    >
      <Circle cx="20" cy="20" r="18" strokeWidth="3" stroke={fill} />
      {QUARTERS.map((each) => (
        <Path key={each} d="M20 5.6v.8" strokeWidth="1.6" transform={turn(each)} stroke={quiet} />
      ))}
      {ran === null ? null : (
        <Circle
          cx="20"
          cy="20"
          r="18"
          strokeWidth="3"
          stroke={color ?? ink}
          strokeDasharray={`${((ran / 60) * RIM).toFixed(2)} ${RIM}`}
          transform={turn(minute - ran * 6 - 90)}
        />
      )}
      <Path d="M20 20v-7" strokeWidth="2.6" transform={turn(hour)} stroke={ink} />
      <Path d="M20 20V8.5" strokeWidth="2" transform={turn(minute)} stroke={ink} />
    </Svg>
  );
}
