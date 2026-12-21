// Novogent's own, copied from packages/ui/src/components/slider.tsx by `pnpm app-kit`.
import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import { cn } from "./lib/utils";

/**
 * A number picked by dragging, where seeing the result matters more than the figure: its name and
 * value over a round track filled in the ink, 44 px under a finger and 32 px for a mouse. `format`
 * writes the value for the eye and for a screen reader. Arrow keys move it one step, Page Up and
 * Page Down ten.
 */
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  format = String,
  onChange,
  disabled,
  name,
  className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
  disabled?: boolean;
  /** Names the control for tests, as other controls do. */
  name?: string;
  className?: string;
}) {
  return (
    <SliderPrimitive.Root
      value={value}
      min={min}
      max={max}
      step={step}
      largeStep={step * 10}
      disabled={disabled}
      name={name}
      onValueChange={onChange}
      thumbAlignment="edge"
      data-slider={name}
      className={cn("min-w-0 data-disabled:opacity-50", className)}
    >
      <div className="flex items-baseline justify-between gap-3">
        <SliderPrimitive.Label className="min-w-0 truncate text-subhead">
          {label}
        </SliderPrimitive.Label>
        <span aria-hidden className="text-footnote text-ink-2 tabular-nums">
          {format(value)}
        </span>
      </div>
      <SliderPrimitive.Control className="flex h-11 touch-none items-center select-none compact:h-8">
        <SliderPrimitive.Track className="h-1.5 w-full rounded-full bg-fill-3 compact:h-1">
          <SliderPrimitive.Indicator className="rounded-full bg-accent" />
          <SliderPrimitive.Thumb
            getAriaValueText={(_, current) => format(current)}
            className="size-6.75 rounded-full bg-elevated shadow-float ring-1 ring-line dark:bg-accent outline-none has-focus-visible:ring-2 has-focus-visible:ring-focus-ring compact:size-4"
          />
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}
