import {
  type CallPhase,
  HALO_STEP,
  haloDots,
  haloEnergy,
  haloMotion,
  haloOrbit,
  haloReach,
  haloRing,
  type HaloMotion,
} from "@novogent/core";
import { type ReactNode, useEffect } from "react";
import { View } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedProps,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { useCSSVariable } from "uniwind";

const Dots = Animated.createAnimatedComponent(Path);
/** How often the voice's level is read, which happens outside the drawing thread. */
const LEVEL_MS = 66;
/** The rings are redrawn at most this often. */
const DRAW_MS = 30;

interface Moment {
  /** Seconds since the rings began to move. */
  t: number;
  level: number;
  /** The rings fade in when the call opens. */
  shown: number;
}

/**
 * Rings of ink dots around the Bot's face that move with the call: they flow in with the person's
 * voice, turn while the Bot thinks (one dot orbiting), and ripple out with the Bot's own voice.
 * The face keeps the only colour; the dots are the page's ink. With reduced motion they hold still.
 */
export function CallHalo({
  phase,
  muted,
  active,
  personLevel,
  botLevel,
  faceSize,
  width,
  children,
}: {
  phase: CallPhase;
  muted: boolean;
  /** Draws only while the call is on screen. */
  active: boolean;
  personLevel: () => number;
  botLevel: () => number;
  /** The face's size in points; the rings start just outside it. */
  faceSize: number;
  /** The room the rings have. */
  width: number;
  children: ReactNode;
}) {
  const still = useReducedMotion();
  const motion = haloMotion(phase, muted);
  const voice = useSharedValue(0);
  const moment = useSharedValue<Moment>({ t: 0, level: 0, shown: still ? 1 : 0 });
  const drawn = useSharedValue(0);
  const moves = active && !still;

  const frames = useFrameCallback(({ timestamp }) => {
    const passed = drawn.value ? timestamp - drawn.value : DRAW_MS;
    if (passed < DRAW_MS) return;
    drawn.value = timestamp;
    const { t, level, shown } = moment.value;
    // The rings' own pace is for 60 frames a second, so two of its steps pass here.
    const next = haloEnergy(haloEnergy(level, voice.value), voice.value);
    moment.value = {
      t: t + Math.min(passed, 100) / 1000,
      level: next,
      shown: Math.min(1, shown + 0.08),
    };
  }, false);
  useEffect(() => {
    frames.setActive(moves);
    return () => frames.setActive(false);
  }, [frames, moves]);

  const source =
    motion === "hear" || motion === "drift" ? personLevel : motion === "speak" ? botLevel : null;
  useEffect(() => {
    if (!moves || !source) {
      voice.value = 0;
      return;
    }
    const timer = setInterval(() => {
      voice.value = source();
    }, LEVEL_MS);
    return () => clearInterval(timer);
  }, [moves, source, voice]);

  const { inner, outer } = haloReach(width, faceSize);
  const rings = Math.max(0, Math.floor((outer - inner) / HALO_STEP) + 1);
  return (
    <View style={{ width, height: width }} className="items-center justify-center">
      <Svg
        width={width}
        height={width}
        style={{ position: "absolute" }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {Array.from({ length: rings }, (_, ring) => (
          <Ring
            key={ring}
            ring={ring}
            motion={motion}
            width={width}
            inner={inner}
            outer={outer}
            moment={moment}
          />
        ))}
        {motion === "orbit" ? (
          <Orbit width={width} inner={inner} outer={outer} moment={moment} />
        ) : null}
      </Svg>
      {children}
    </View>
  );
}

interface Place {
  width: number;
  inner: number;
  outer: number;
  moment: SharedValue<Moment>;
}

/** One ring as one path: each dot is a point of the line, which its round ends draw. */
function Ring({
  ring,
  motion,
  width,
  inner,
  outer,
  moment,
}: Place & { ring: number; motion: HaloMotion }) {
  const ink = String(useCSSVariable("--color-ink"));
  const props = useAnimatedProps(() => {
    const { t, level, shown } = moment.value;
    const radius = inner + ring * HALO_STEP;
    const { turn, reach, size, alpha } = haloRing({ motion, t, ring, radius, inner, outer, level });
    const count = haloDots(radius);
    const centre = width / 2;
    let d = "";
    for (let dot = 0; dot < count; dot += 1) {
      const angle = (dot / count) * 2 * Math.PI + turn + (ring % 2) * (Math.PI / count);
      const x = centre + Math.cos(angle) * reach;
      const y = centre + Math.sin(angle) * reach;
      d += `M${x.toFixed(1)} ${y.toFixed(1)}h.01`;
    }
    return { d, strokeWidth: size * 2, strokeOpacity: alpha * shown };
  });
  return <Dots animatedProps={props} stroke={ink} strokeLinecap="round" fill="none" />;
}

/** One dot circles the face while the words are read or the Bot works on the answer. */
function Orbit({ width, inner, outer, moment }: Place) {
  const ink = String(useCSSVariable("--color-ink"));
  const props = useAnimatedProps(() => {
    const { t, shown } = moment.value;
    const { angle, radius, size } = haloOrbit(t, inner, outer);
    const x = width / 2 + Math.cos(angle) * radius;
    const y = width / 2 + Math.sin(angle) * radius;
    return {
      d: `M${x.toFixed(1)} ${y.toFixed(1)}h.01`,
      strokeWidth: size * 2,
      strokeOpacity: shown,
    };
  });
  return <Dots animatedProps={props} stroke={ink} strokeLinecap="round" fill="none" />;
}
