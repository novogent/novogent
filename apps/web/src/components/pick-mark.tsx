import { cn } from "@novogent/ui/lib/utils";
import { Check, Minus } from "lucide-react";

/**
 * The round mark that picks an entry, drawn over a visually hidden checkbox so the keyboard and a
 * screen reader treat it as one. `mixed` is the bar's "all" while only some are picked.
 */
export function PickMark({
  label,
  checked,
  mixed = false,
  onChange,
  className,
  ...data
}: {
  label: string;
  checked: boolean;
  mixed?: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
} & { [hook: `data-${string}`]: string | undefined }) {
  const on = checked || mixed;
  return (
    <label
      title={label}
      className={cn(
        "relative grid size-8 flex-none cursor-pointer place-items-center rounded-full has-focus-visible:outline-2 has-focus-visible:outline-focus-ring pointer-coarse:size-11",
        className,
      )}
    >
      <input
        type="checkbox"
        className="sr-only"
        aria-label={label}
        checked={checked}
        ref={(input) => {
          if (input) input.indeterminate = mixed && !checked;
        }}
        onChange={(event) => onChange(event.target.checked)}
        {...data}
      />
      <span
        aria-hidden
        className={cn(
          "grid size-5 place-items-center rounded-full transition-colors",
          on ? "bg-accent text-accent-ink" : "bg-elevated ring-[1.5px] ring-line-strong ring-inset",
        )}
      >
        {checked ? (
          <Check className="size-3.5" strokeWidth={3} />
        ) : mixed ? (
          <Minus className="size-3.5" strokeWidth={3} />
        ) : null}
      </span>
    </label>
  );
}
