// Novogent's own, copied from packages/ui/src/components/field.tsx by `pnpm app-kit`.
import { cn } from "./lib/utils";
import { useId, type ComponentProps, type ReactNode } from "react";

/**
 * A text field's look (`field-surface`): the field's white with its edge, 44 px under a finger with
 * 16 px text (iOS zooms a page on less), 32 px for a mouse, the focus blue for its edge
 * while focused and the danger edge when `aria-invalid`. A textarea grows with `field-sizing`.
 */
export const fieldClass =
  "field-surface w-full min-w-0 rounded-lg px-3 text-body text-ink outline-none placeholder:text-ink-3 disabled:opacity-60";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(fieldClass, "h-control-field", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        fieldClass,
        "field-sizing-content min-h-28 resize-y py-2.5 compact:min-h-20 compact:py-1.5",
        className,
      )}
      {...props}
    />
  );
}

/**
 * A field with its label above it and a line under it that turns into the error when there is one,
 * all three flush with the field's edge, as the admin sets a form.
 */
export function Field({
  id: fixedId,
  label,
  hint,
  error,
  aside,
  className,
  children,
}: {
  /** The control's id when something outside reads it (a form's own `#email`); otherwise generated. */
  id?: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  /** A short note or control at the label's end (a count, "Optional"). */
  aside?: ReactNode;
  className?: string;
  children: (props: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode;
}) {
  const generated = useId();
  const id = fixedId ?? generated;
  const note = useId();
  const line = error ?? hint;
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-subhead font-medium text-ink">
          {label}
        </label>
        {aside}
      </div>
      {children({ id, describedBy: line ? note : undefined, invalid: Boolean(error) })}
      {line ? (
        <p
          id={note}
          role={error ? "alert" : undefined}
          className={cn("text-footnote text-pretty", error ? "text-danger" : "text-ink-2")}
        >
          {line}
        </p>
      ) : null}
    </div>
  );
}
