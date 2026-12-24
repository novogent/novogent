import type { BotFaceState } from "@novogent/tokens";
import { cn } from "@novogent/ui/lib/utils";

import { BotFace } from "@/components/bot-face";

interface Face {
  id: string;
  hue?: number;
  state?: BotFaceState;
}

/** Where each face of a stack sits, as fractions of the stack's size, by how many there are. */
const LAYOUTS: Record<number, { x: number; y: number }[]> = {
  1: [{ x: 0.19, y: 0.19 }],
  2: [
    { x: 0, y: 0 },
    { x: 0.38, y: 0.38 },
  ],
  3: [
    { x: 0, y: 0.04 },
    { x: 0.38, y: 0.04 },
    { x: 0.19, y: 0.38 },
  ],
};

/**
 * A group's face for a list row: up to three members' faces huddled in one square, the newest
 * speaker's state on each. A larger group shows its first three.
 */
export function FaceStack({
  faces,
  size,
  className,
}: {
  faces: readonly Face[];
  size: number;
  className?: string;
}) {
  const shown = faces.slice(0, 3);
  const layout = LAYOUTS[shown.length] ?? LAYOUTS[1] ?? [];
  const face = Math.max(18, Math.round(size * 0.62));
  return (
    <span
      aria-hidden
      className={cn("relative inline-block flex-none", className)}
      style={{ width: size, height: size }}
    >
      {shown.map((member, index) => {
        const spot = layout[index] ?? { x: 0, y: 0 };
        return (
          <span
            key={member.id}
            className="absolute"
            style={{ left: spot.x * size, top: spot.y * size, zIndex: index }}
          >
            <BotFace
              botId={member.id}
              hue={member.hue}
              size={face}
              state={member.state ?? "idle"}
            />
          </span>
        );
      })}
    </span>
  );
}

/**
 * The members side by side, a little overlapping. The one who has the floor steps forward and the
 * others make room; only transform moves.
 */
export function FaceRow({
  faces,
  size,
  speaking = null,
  className,
}: {
  faces: readonly Face[];
  size: number;
  speaking?: string | null;
  className?: string;
}) {
  return (
    <span aria-hidden className={cn("inline-flex flex-none items-center", className)}>
      {faces.map((member, index) => (
        <span
          key={member.id}
          className="relative flex transition-transform duration-[280ms] ease-spring"
          style={{
            marginInlineStart: index === 0 ? 0 : -size * 0.28,
            zIndex: member.id === speaking ? faces.length : faces.length - index,
            transform:
              speaking === null
                ? undefined
                : member.id === speaking
                  ? "scale(1.12)"
                  : "scale(0.92)",
          }}
        >
          <BotFace botId={member.id} hue={member.hue} size={size} state={member.state ?? "idle"} />
        </span>
      ))}
    </span>
  );
}
