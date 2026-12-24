// Novogent's own, copied from packages/ui/src/components/filter-pills.tsx by `pnpm app-kit`.
import { cn } from "./lib/utils";
import type { ReactNode } from "react";

/** A status dot's colour: working, waiting, failing, or `quiet` grey for idle. */
const DOT = {
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  quiet: "bg-ink-3",
} as const;

/**
 * Filters over a list as a row of pills, one chosen: the chosen pill is the ink, the others white
 * on the grey ground, or the faint grey inside a white card (`surface="card"`), each in 13 px
 * medium words at either density. Each may carry a count and a status dot, which breathes with
 * `pulse`; a count of nothing shows neither, so only what is there draws the eye. Pressing the chosen pill again chooses `reset`: by default the first option, which by
 * convention shows everything. Toggle buttons in a labelled group, so a screen reader announces
 * which one is pressed; `data-filter` names each for tests.
 */
export function FilterPills<T extends string>({
  label,
  value,
  options,
  onChange,
  reset = options[0]?.value ?? null,
  surface = "ground",
  className,
}: {
  label: string;
  value: T;
  options: readonly {
    value: T;
    label: ReactNode;
    count?: number;
    /** A status dot before the words. */
    dot?: keyof typeof DOT;
    /** The dot breathes, for what waits for the person; it holds still under reduced motion. */
    pulse?: boolean;
  }[];
  onChange: (value: T) => void;
  /**
   * What pressing the chosen pill again chooses, named when the option that shows everything leads
   * another row; null keeps the chosen pill, for pills that pick one view among several.
   */
  reset?: T | null;
  surface?: "ground" | "card";
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        // The row scrolls, so its box reaches past the pills by the width of their focus ring.
        "-m-1 flex min-w-0 gap-2 overflow-x-auto p-1 [scrollbar-width:none] compact:gap-1.5",
        className,
      )}
    >
      {options.map((option) => {
        const chosen = option.value === value;
        const none = option.count === 0;
        return (
          <button
            key={option.value}
            type="button"
            data-filter={option.value}
            aria-pressed={chosen}
            onClick={() => onChange(chosen && reset !== null ? reset : option.value)}
            className={cn(
              "pressable inline-flex h-9 flex-none items-center gap-1.75 rounded-full px-3.5 text-footnote font-medium whitespace-nowrap select-none compact:h-8.5 compact:px-3.25 compact:text-subhead",
              chosen
                ? "bg-accent text-accent-ink"
                : surface === "card"
                  ? "bg-fill-1 text-ink hover:bg-fill-2"
                  : "bg-elevated text-ink hover:bg-elevated-hover",
            )}
          >
            {option.dot && !none ? (
              <span
                aria-hidden
                className={cn(
                  "size-2 flex-none rounded-full",
                  DOT[option.dot],
                  option.pulse && "motion-safe:animate-pulse",
                )}
              />
            ) : null}
            {option.label}
            {option.count !== undefined && !none ? (
              <span className="tabular-nums opacity-62">{option.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
