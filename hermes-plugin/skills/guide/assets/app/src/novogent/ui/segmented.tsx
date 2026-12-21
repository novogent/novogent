// Novogent's own, copied from packages/ui/src/components/segmented.tsx by `pnpm app-kit`.
import { cn } from "./lib/utils";
import { useId, type CSSProperties, type ReactNode } from "react";

/**
 * Two to five choices side by side, one picked, on a round track whose pill slides to the choice;
 * the choices are equal, each as wide as the widest, in 13 px words.
 * A value the person picks (`look="choice"`, the default) is the ink pill with `accent-ink` words on
 * a `fill-1` track, or a white track where it stands on the grey ground (`surface="ground"`); a
 * switch between views of one page (`look="view"`) is a raised white pill on the `fill-2` track.
 * Native radios, so arrow keys move between them and a screen reader announces the group and the
 * position; `name` is each choice's accessible name when its label is an icon.
 */
export function Segmented<T extends string>({
  legend,
  value,
  options,
  onChange,
  look = "choice",
  surface = "card",
  className,
}: {
  legend: string;
  value: T;
  options: readonly { value: T; label: ReactNode; name: string }[];
  onChange: (value: T) => void;
  look?: "choice" | "view";
  /** What the track stands on, for a choice: a card's white, or the page's grey ground. */
  surface?: "card" | "ground";
  className?: string;
}) {
  const group = useId();
  const choice = look === "choice";
  const index = options.findIndex((option) => option.value === value);
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="sr-only">{legend}</legend>
      <div
        className={cn(
          "relative grid auto-cols-fr grid-flow-col rounded-full [--dir:1] rtl:[--dir:-1]",
          !choice ? "bg-fill-2 p-0.75" : surface === "ground" ? "bg-elevated" : "bg-fill-1",
        )}
        style={{ "--count": options.length, "--index": index } as CSSProperties}
      >
        {index >= 0 ? (
          <span
            aria-hidden
            className={cn(
              "absolute translate-x-[calc(var(--index)*100%*var(--dir))] rounded-full transition-transform duration-280 ease-sheet",
              choice
                ? "inset-y-0 start-0 w-[calc(100%/var(--count))] bg-accent"
                : "inset-y-0.75 start-0.75 w-[calc((100%-0.375rem)/var(--count))] bg-elevated shadow-float",
            )}
          />
        ) : null}
        {options.map((option) => (
          <label
            key={option.value}
            title={option.name}
            className={cn(
              "relative flex min-w-0 cursor-pointer items-center justify-center rounded-full text-footnote font-medium text-ink-2 transition-colors duration-150 select-none has-focus-visible:outline-2 has-focus-visible:outline-focus-ring compact:text-subhead",
              choice
                ? "h-11 has-checked:text-accent-ink hover:not-has-checked:text-ink compact:h-9"
                : "h-9 hover:text-ink has-checked:text-ink compact:h-8.5",
            )}
          >
            <input
              type="radio"
              name={group}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              aria-label={option.name}
              className="sr-only"
            />
            <span aria-hidden className="truncate px-3">
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
