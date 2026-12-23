import { Input } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";

/** The limit per decision in dollars, as the person types it. */
export function SpendInput({
  id,
  errorId,
  value,
  invalid,
  disabled = false,
  onChange,
  full = false,
}: {
  id: string;
  errorId: string;
  value: string;
  invalid: boolean;
  disabled?: boolean;
  onChange: (value: string) => void;
  full?: boolean;
}) {
  return (
    <span className="relative block">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 start-3.5 flex items-center text-body text-ink-2"
      >
        $
      </span>
      <Input
        id={id}
        name="spend"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "h-11 rounded-xl bg-fill-1 ps-7.5 font-heading text-title tabular-nums compact:h-11",
          full ? "w-full" : "w-33",
        )}
      />
    </span>
  );
}
