import type { CallPhase } from "./call.ts";

/** Gap between two dots, and between two rings of them, in points. */
export const HALO_STEP = 11;
/** How far a dot travels on the loudest voice. */
const SWING = 7;
const WAVELENGTH = 46;

export type HaloMotion = "still" | "breathe" | "drift" | "hear" | "orbit" | "speak";

const MOTION: Record<CallPhase, HaloMotion> = {
  connecting: "breathe",
  listening: "drift",
  hearing: "hear",
  transcribing: "orbit",
  thinking: "orbit",
  speaking: "speak",
  waiting: "still",
  ended: "still",
};

/** How the rings around the Bot's face move now. */
export const haloMotion = (phase: CallPhase, muted: boolean): HaloMotion =>
  muted && (phase === "listening" || phase === "hearing") ? "still" : MOTION[phase];

/** Where the rings start and end in a square of `width` around a face of `faceSize`. */
export function haloReach(width: number, faceSize: number) {
  "worklet";
  return { inner: faceSize / 2 + 16, outer: width / 2 - 4 };
}

/** The dots of one ring. */
export function haloDots(radius: number): number {
  "worklet";
  return Math.max(12, Math.floor((2 * Math.PI * radius) / HALO_STEP));
}

/** The next value of how loud the rings show the voice: quick to rise, slow to fall. */
export function haloEnergy(now: number, target: number): number {
  "worklet";
  return now + (target - now) * (target > now ? 0.45 : 0.08);
}

/** One ring at `t` seconds: how far it is turned and moved, its dots' radius and how plain it is. */
export function haloRing({
  motion,
  t,
  ring,
  radius,
  inner,
  outer,
  level,
}: {
  motion: HaloMotion;
  t: number;
  ring: number;
  radius: number;
  inner: number;
  outer: number;
  level: number;
}) {
  "worklet";
  const breathe = motion === "breathe" ? 0.6 + 0.4 * Math.sin(t * 2.4) : 1;
  const quiet = motion === "still" ? 0.55 : 1;
  const depth = (radius - inner) / Math.max(1, outer - inner);
  const turn =
    motion === "orbit"
      ? t * 0.35 * (ring % 2 === 0 ? 1 : -0.6)
      : motion === "drift"
        ? t * 0.04 * (ring % 2 === 0 ? 1 : -1)
        : 0;
  // The person's voice flows in toward the face; the Bot's ripples out from it.
  const direction = motion === "speak" ? -1 : 1;
  const wave = Math.sin(((radius - inner) / WAVELENGTH) * 2 * Math.PI + direction * t * 7);
  return {
    turn,
    reach: radius + level * SWING * wave * (1 - depth * 0.4),
    size: 1.7 - depth * 0.9 + level * 0.6 * Math.max(0, wave),
    alpha: quiet * breathe * Math.max(0.06, (0.5 - depth * 0.42) * (1 + level * 0.8)),
  };
}

/** The one dot that circles the face while the words are read or the Bot works on the answer. */
export function haloOrbit(t: number, inner: number, outer: number) {
  "worklet";
  return { angle: t * 1.4 - Math.PI / 2, radius: inner + (outer - inner) * 0.35, size: 3 };
}
