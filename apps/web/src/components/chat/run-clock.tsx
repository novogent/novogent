import { runFace } from "@novogent/core";
import { cn } from "@novogent/ui/lib/utils";

const QUARTERS = [0, 90, 180, 270];

/**
 * A run on a small clock: the hands stand at its end, and its text colour fills the rim over the
 * minutes it took, all the way round from an hour. Decorative: the words beside it say the times.
 */
export function RunClock({
  from,
  to,
  color,
  className,
}: {
  /** Null when the start isn't known: the rim stays bare. */
  from: number | null;
  to: number;
  color?: string;
  className?: string;
}) {
  const { hour, minute, ran } = runFace(from, to);
  const turn = (degrees: number) => `rotate(${degrees.toFixed(1)} 20 20)`;
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      strokeLinecap="round"
      aria-hidden
      data-run-clock
      style={color ? { color } : undefined}
      className={cn("size-9.5 flex-none", className)}
    >
      <circle cx="20" cy="20" r="18" strokeWidth="3" className="stroke-fill-2" />
      {QUARTERS.map((each) => (
        <path
          key={each}
          d="M20 5.6v.8"
          strokeWidth="1.6"
          transform={turn(each)}
          className="stroke-ink-3"
        />
      ))}
      {ran === null ? null : (
        <circle
          cx="20"
          cy="20"
          r="18"
          pathLength="60"
          strokeWidth="3"
          stroke="currentColor"
          strokeDasharray={`${ran.toFixed(2)} 60`}
          transform={turn(minute - ran * 6 - 90)}
        />
      )}
      <path d="M20 20v-7" strokeWidth="2.6" transform={turn(hour)} className="stroke-ink" />
      <path d="M20 20V8.5" strokeWidth="2" transform={turn(minute)} className="stroke-ink" />
    </svg>
  );
}
