import { Field, Input } from "@novogent/ui/components/field";
import type { ComponentProps } from "react";

/** A field for a memory space's key, hidden as it is typed. */
export function KeyField({
  value,
  onChange,
  ...field
}: Pick<ComponentProps<typeof Field>, "label" | "hint" | "error"> & {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field {...field}>
      {({ id, describedBy, invalid }) => (
        <Input
          id={id}
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={value}
          maxLength={4000}
          onChange={(event) => onChange(event.target.value)}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
        />
      )}
    </Field>
  );
}
