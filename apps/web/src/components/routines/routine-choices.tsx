import type { Routine } from "@novogent/api/schemas/routines";
import { useTranslation } from "@novogent/i18n";
import { Field } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";

/** What becomes of a time that passed while the routine could not run. */
export function IfMissedChoice({
  value,
  onChange,
}: {
  value: Routine["ifMissed"];
  onChange: (value: Routine["ifMissed"]) => void;
}) {
  const { t } = useTranslation();
  return (
    <Field label={t("routines.detail.ifMissed.label")} hint={t("routines.detail.ifMissed.note")}>
      {({ id, describedBy }) => (
        <Select
          id={id}
          name="routine-if-missed"
          value={value}
          onValueChange={onChange}
          options={[
            { value: "run", label: t("routines.detail.ifMissed.run") },
            { value: "skip", label: t("routines.detail.ifMissed.skip") },
          ]}
          aria-describedby={describedBy}
        />
      )}
    </Field>
  );
}
