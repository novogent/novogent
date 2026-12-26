import {
  HALO_STEP,
  haloDots,
  haloEnergy,
  haloMotion,
  haloOrbit,
  haloReach,
  haloRing,
  type CallPhase,
} from "@novogent/core";
import { useEffect, useRef, type ReactNode } from "react";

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
  const motion = haloMotion(phase, muted);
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
      state.energy = haloEnergy(state.energy, target);
      // Dots fade in when the call opens instead of appearing at once.
      state.shown = still ? 1 : Math.min(1, state.shown + 0.04);
      const { shown } = state;
      const level = still ? 0 : state.energy;

      const centre = width / 2;
      const { inner, outer } = haloReach(width, faceSize);
      context.clearRect(0, 0, width, width);
      context.fillStyle = ink;
      let ring = 0;
      for (let radius = inner; radius <= outer; radius += HALO_STEP, ring += 1) {
        const { turn, reach, size, alpha } = haloRing({
          motion,
          t,
          ring,
          radius,
          inner,
          outer,
          level,
        });
        const count = haloDots(radius);
        context.globalAlpha = shown * alpha;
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
        const { angle, radius, size } = haloOrbit(t, inner, outer);
        context.globalAlpha = shown;
        context.beginPath();
        context.arc(
          centre + Math.cos(angle) * radius,
          centre + Math.sin(angle) * radius,
          size,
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
    // The rings give way to the words and buttons under them on a short screen, down to the face.
    <div className="relative grid aspect-square h-[min(20rem,42dvh)] min-h-32 place-items-center sm:h-[min(24rem,46dvh)]">
      <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full text-ink" />
      {children}
    </div>
  );
}
