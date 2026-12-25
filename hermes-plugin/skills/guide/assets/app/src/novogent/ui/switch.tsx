// Novogent's own, copied from packages/ui/src/components/switch.tsx by `pnpm app-kit`.
import { cn } from "./lib/utils";

/**
 * An on-off switch: a 51 by 31 px track under a finger and 34 by 20 px for a mouse, in the accent
 * when on, inside a 44 px target (32 px for a mouse). Its click never
 * reaches a link or row around it. `busy` shows the new state while the change is on its way and
 * takes no other press. `label` names what it switches; the state is read from `aria-checked`.
 */
export function Switch({
  checked,
  onCheckedChange,
  label,
  disabled = false,
  busy = false,
  describedBy,
  id,
  className,
}: {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  busy?: boolean;
  describedBy?: string;
  id?: string;
  className?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      aria-busy={busy || undefined}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!busy) onCheckedChange(!checked);
      }}
      className={cn(
        "group/switch relative focus-visible:z-1 grid h-11 w-13 shrink-0 place-items-center rounded-full disabled:cursor-not-allowed compact:h-8 compact:w-10",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "relative h-7.75 w-12.75 rounded-full transition-[background-color,box-shadow,opacity] duration-200 group-disabled/switch:opacity-50 compact:h-5 compact:w-8.5",
          checked ? "bg-accent" : "bg-fill-3",
          busy && "opacity-70",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-6.75 rounded-full bg-elevated shadow-float transition-transform duration-200 ease-out rtl:right-0.5 rtl:left-auto compact:size-4",
            checked &&
              "translate-x-5 rtl:-translate-x-5 compact:translate-x-3.5 compact:rtl:-translate-x-3.5",
          )}
        />
      </span>
    </button>
  );
}
