import { useTranslation } from "@novogent/i18n";
import { IconButton } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { Eye, EyeOff } from "lucide-react";
import { useState, type InputHTMLAttributes, type ReactNode } from "react";

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "id">;

/**
 * A labelled field with its hint and its error under it, tied to the input for screen readers. It
 * keeps the shared field's look and takes a fixed `id`, because forms and their checks address
 * these inputs by it (`#connection-address`, `#password-site`).
 */
export function TextField({
  id,
  label,
  hint,
  error,
  value,
  onChange,
  trailing,
  ...input
}: InputProps & {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  value: string;
  onChange: (value: string) => void;
  trailing?: ReactNode;
}) {
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block px-1 text-footnote font-medium text-ink-2">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={described || undefined}
          {...input}
          className={cn(trailing ? "pe-13" : undefined, input.className)}
        />
        {trailing ? (
          <div className="absolute inset-y-0 end-1 flex items-center">{trailing}</div>
        ) : null}
      </div>
      {error ? (
        <p id={`${id}-error`} className="px-1 text-footnote text-danger">
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={`${id}-hint`} className="px-1 text-footnote text-pretty text-ink-2">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/**
 * A field for a password, key or card code: masked unless the person shows it, never filled from
 * or offered to the browser's own saved passwords, and never spell-checked.
 */
export function SecretField(props: Parameters<typeof TextField>[0]) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  return (
    <TextField
      {...props}
      type={shown ? "text" : "password"}
      autoComplete={props.autoComplete ?? "new-password"}
      spellCheck={false}
      autoCapitalize="off"
      autoCorrect="off"
      trailing={
        <IconButton
          size="md"
          label={shown ? t("connections.field.hide") : t("connections.field.show")}
          aria-pressed={shown}
          onClick={() => setShown((value) => !value)}
        >
          {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </IconButton>
      }
    />
  );
}

/**
 * A row of choices that behaves as one radio group, as pills that wrap: its choices' words are too
 * long in Turkish for the shared segmented control's equal columns on a phone.
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 block px-1 text-footnote font-medium text-ink-2">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={`relative pressable flex h-11 cursor-pointer items-center rounded-full px-4 text-subhead font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-ring ${value === option.value ? "bg-accent text-accent-ink" : "bg-fill-2 text-ink"}`}
          >
            <input
              type="radio"
              name={label}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
