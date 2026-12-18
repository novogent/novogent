import type { CallPhase } from "@novogent/core";
import { useEffect, useRef, type ReactNode } from "react";

/** Gap between two dots, and between two rings of them, in CSS pixels. */
const STEP = 11;
/** How far a dot travels on the loudest voice. */
const SWING = 7;
const WAVELENGTH = 46;

type Motion = "still" | "breathe" | "drift" | "hear" | "orbit" | "speak";

const MOTION: Record<CallPhase, Motion> = {
  connecting: "breathe",
  listening: "drift",
  hearing: "hear",
  transcribing: "orbit",
  thinking: "orbit",
  speaking: "speak",
  waiting: "still",
  ended: "still",
};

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
  children,
}: {
  phase: CallPhase;
  muted: boolean;
  /** Draws only while the call is on screen. */
  active: boolean;
  personLevel: () => number;
  botLevel: () => number;
  /** The face's size in CSS pixels; the rings start just outside it. */
  faceSize: number;
  children: ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const motion: Motion =
    muted && (phase === "listening" || phase === "hearing") ? "still" : MOTION[phase];
  const levels = useRef({ personLevel, botLevel });
  levels.current = { personLevel, botLevel };
  // Kept across phases, so a new phase moves on from where the dots are instead of starting over.
  const kept = useRef({ energy: 0, shown: 0 });

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context || !active) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let ink = getComputedStyle(element).color;
    let width = 0;
    let frame = 0;
    const started = performance.now();

    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      width = element.clientWidth;
      element.width = Math.round(width * ratio);
      element.height = Math.round(width * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);

    const draw = (now: number) => {
      const t = still ? 0 : (now - started) / 1000;
      // Colours follow the theme; reading them once a second is plenty.
      if (frame % 60 === 0) ink = getComputedStyle(element).color;
      frame += 1;
      const target =
        motion === "hear" || motion === "drift"
          ? levels.current.personLevel()
          : motion === "speak"
            ? levels.current.botLevel()
            : 0;
      const state = kept.current;
      state.energy += (target - state.energy) * (target > state.energy ? 0.45 : 0.08);
      // Dots fade in when the call opens instead of appearing at once.
      state.shown = still ? 1 : Math.min(1, state.shown + 0.04);
      const { shown } = state;
      const level = still ? 0 : state.energy;

      const centre = width / 2;
      const inner = faceSize / 2 + 16;
      const outer = centre - 4;
      context.clearRect(0, 0, width, width);
      context.fillStyle = ink;
      const breathe = motion === "breathe" ? 0.6 + 0.4 * Math.sin(t * 2.4) : 1;
      const quiet = motion === "still" ? 0.55 : 1;
      let ring = 0;
      for (let radius = inner; radius <= outer; radius += STEP, ring += 1) {
        const depth = (radius - inner) / Math.max(1, outer - inner);
        const count = Math.max(12, Math.floor((2 * Math.PI * radius) / STEP));
        const turn =
          motion === "orbit"
            ? t * 0.35 * (ring % 2 === 0 ? 1 : -0.6)
            : motion === "drift"
              ? t * 0.04 * (ring % 2 === 0 ? 1 : -1)
              : 0;
        // The person's voice flows in toward the face; the Bot's ripples out from it.
        const direction = motion === "speak" ? -1 : 1;
        const wave = Math.sin(((radius - inner) / WAVELENGTH) * 2 * Math.PI + direction * t * 7);
        const reach = radius + level * SWING * wave * (1 - depth * 0.4);
        const size = 1.7 - depth * 0.9 + level * 0.6 * Math.max(0, wave);
        context.globalAlpha =
          shown * quiet * breathe * Math.max(0.06, (0.5 - depth * 0.42) * (1 + level * 0.8));
        for (let dot = 0; dot < count; dot += 1) {
          const angle = (dot / count) * 2 * Math.PI + turn + (ring % 2) * (Math.PI / count);
          context.beginPath();
          context.arc(
            centre + Math.cos(angle) * reach,
            centre + Math.sin(angle) * reach,
            size,
            0,
            2 * Math.PI,
          );
          context.fill();
        }
      }
      if (motion === "orbit") {
        // One dot circles the face while the words are read or the Bot works on the answer.
        const angle = t * 1.4 - Math.PI / 2;
        const radius = inner + (outer - inner) * 0.35;
        context.globalAlpha = shown;
        context.beginPath();
        context.arc(
          centre + Math.cos(angle) * radius,
          centre + Math.sin(angle) * radius,
          3,
          0,
          2 * Math.PI,
        );
        context.fill();
      }
      context.globalAlpha = 1;
      if (!still) animation = requestAnimationFrame(draw);
    };
    let animation = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animation);
      observer.disconnect();
    };
  }, [active, motion, faceSize]);

  return (
    // A short phone gives the rings less room, never the words under them.
    <div className="relative grid size-[min(20rem,42dvh)] shrink-0 place-items-center sm:size-[min(24rem,46dvh)]">
      <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full text-ink" />
      {children}
    </div>
  );
}
