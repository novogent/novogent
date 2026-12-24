import { cn } from "@novogent/ui/lib/utils";
import { useId, type ReactNode } from "react";

/**
 * One choice of a few, each a row with its words and a line on what it does. Native radios, so the
 * arrow keys move between them and a screen reader announces the group and the position. A
 * `disabled` choice stays listed and is skipped by the arrows; its `note` says why, or anything
 * else the person should know about it.
 */
export function ChoiceList<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T;
  options: readonly {
    value: T;
    label: string;
    hint: string;
    disabled?: boolean;
    note?: ReactNode;
  }[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <fieldset className="min-w-0">
      <legend id={id} className="px-1 pb-2 text-footnote font-medium text-ink-2">
        {legend}
      </legend>
      <div role="radiogroup" aria-labelledby={id} className="card overflow-hidden">
        {options.map((option, index) => (
          <label
            key={option.value}
            className={cn(
              // Holds the unseen input, which else stands still while a sheet scrolls under it.
              "relative flex min-h-13 items-start gap-3 px-4 py-3 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-focus-ring",
              option.disabled ? "cursor-not-allowed" : "cursor-pointer",
            )}
          >
            <input
              type="radio"
              name={id}
              value={option.value}
              checked={value === option.value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            <span
              aria-hidden
              className={cn(
                "mt-0.5 grid size-5 flex-none place-items-center rounded-full ring-[1.5px] ring-inset",
                value === option.value
                  ? "bg-accent ring-accent"
                  : option.disabled
                    ? "ring-line"
                    : "ring-line-strong",
              )}
            >
              {value === option.value ? (
                <span className="size-2 rounded-full bg-accent-ink" />
              ) : null}
            </span>
            <span className={cn("min-w-0 flex-1", index < options.length - 1 && "pb-1")}>
              <span className="block text-body">{option.label}</span>
              <span className="block text-footnote text-ink-2">{option.hint}</span>
              {option.note ? (
                <span className="mt-1 block text-footnote text-pretty">{option.note}</span>
              ) : null}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
