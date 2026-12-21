import { cn } from "@novogent/ui/lib/utils";
import { AlarmClock, TriangleAlert } from "lucide-react";

const TICKS = [0, 90, 180, 270];

/**
 * A routine run's mark: a clock face whose hands stand at the time the run landed (`at`), on this
 * device's clock. A run with no known time takes the alarm clock, a failed one the warning sign.
 * Decorative: the words beside it say the time and how the run ended.
 */
export function RunDial({ at, failed = false }: { at: number | null; failed?: boolean }) {
  const when = at === null ? null : new Date(at);
  return (
    <span
      aria-hidden
      data-run-dial={failed ? "failed" : "ok"}
      className={cn(
        "grid size-10 flex-none place-items-center rounded-full",
        failed ? "bg-danger-soft text-danger" : "bg-bg text-ink",
      )}
    >
      {failed ? (
        <TriangleAlert className="size-4.5" strokeWidth={2} />
      ) : when ? (
        <svg
          viewBox="0 0 40 40"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          className="size-10"
        >
          {TICKS.map((turn) => (
            <path
              key={turn}
              d="M20 5v2"
              strokeWidth={1.5}
              transform={`rotate(${turn} 20 20)`}
              className="text-ink-3"
            />
          ))}
          <path
            d="M20 20v-7"
            strokeWidth={2.5}
            transform={`rotate(${(when.getHours() % 12) * 30 + when.getMinutes() / 2} 20 20)`}
          />
          <path
            d="M20 20V9.5"
            strokeWidth={1.75}
            transform={`rotate(${when.getMinutes() * 6} 20 20)`}
          />
        </svg>
      ) : (
        <AlarmClock className="size-4.5" strokeWidth={1.85} />
      )}
    </span>
  );
}
