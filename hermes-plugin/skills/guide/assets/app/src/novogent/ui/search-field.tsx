// Novogent's own, copied from packages/ui/src/components/search-field.tsx by `pnpm app-kit`.
import { cn } from "./lib/utils";
import { Search } from "lucide-react";
import { useId, type ReactNode, type Ref } from "react";

/**
 * The search pill the boards draw: the elevated white, 44 px under a finger and 40 px for a mouse,
 * a magnifier, the words and an optional `end` such as a close disc. Escape clears the words, and
 * with none left calls `onEscape`; Enter calls `onSubmit`. The caller sets its width.
 */
export function SearchField({
  label,
  placeholder = label,
  value,
  onChange,
  onSubmit,
  onEscape,
  onBlur,
  end,
  id,
  name,
  inputRef,
  describedBy,
  autoFocus,
  className,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  onEscape?: () => void;
  onBlur?: () => void;
  end?: ReactNode;
  id?: string;
  name?: string;
  inputRef?: Ref<HTMLInputElement>;
  describedBy?: string;
  autoFocus?: boolean;
  className?: string;
}) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.();
      }}
      className={cn(
        "flex h-11 min-w-0 items-center gap-2 rounded-full bg-elevated ps-3.5 shadow-card has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-ring compact:h-10 compact:ps-3",
        end ? "pe-1.5 compact:pe-1" : "pe-4 compact:pe-3.5",
        className,
      )}
    >
      <Search aria-hidden className="size-4.5 flex-none text-ink-3 compact:size-4" />
      <label htmlFor={fieldId} className="sr-only">
        {label}
      </label>
      <input
        ref={inputRef}
        id={fieldId}
        name={name}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || (!value && !onEscape)) return;
          event.preventDefault();
          if (value) onChange("");
          else onEscape?.();
        }}
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        aria-describedby={describedBy}
        // A field that opens on a press of the bar's search takes the typing at once.
        autoFocus={autoFocus}
        className="h-full min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-3 [&::-webkit-search-cancel-button]:hidden"
      />
      {end}
    </form>
  );
}
