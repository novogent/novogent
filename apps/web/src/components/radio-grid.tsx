import { useRef, type KeyboardEvent, type ReactNode } from "react";

import { lineKey } from "@/lib/arrow-keys";

/**
 * A radio group of buttons with one tab stop: arrows move the choice, Home and End jump to the ends.
 * `label` names an option whose rendering carries no words.
 */
export function RadioGrid<T extends string | number>({
  labelledBy,
  className,
  itemClassName = "pressable rounded-full",
  options,
  value,
  onChange,
  render,
  label,
}: {
  labelledBy: string;
  className: string;
  itemClassName?: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  render: (option: T, selected: boolean) => ReactNode;
  label?: (option: T) => string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const chosen = options.indexOf(value);
  // A value outside the options (a colour another app set) checks none; Tab still reaches the first.
  const reachable = Math.max(0, chosen);
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = options.length - 1;
    const key = lineKey(event);
    const next =
      key === "ArrowRight" || key === "ArrowDown"
        ? index === last
          ? 0
          : index + 1
        : key === "ArrowLeft" || key === "ArrowUp"
          ? index === 0
            ? last
            : index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    const option = options[next];
    if (option === undefined) return;
    onChange(option);
    refs.current[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className={className}>
      {options.map((option, index) => {
        const selected = index === chosen;
        return (
          <button
            key={option}
            ref={(element) => {
              refs.current[index] = element;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={label?.(option)}
            title={label?.(option)}
            tabIndex={index === reachable ? 0 : -1}
            onClick={() => onChange(option)}
            onKeyDown={(event) => move(event, index)}
            className={itemClassName}
          >
            {render(option, selected)}
          </button>
        );
      })}
    </div>
  );
}
