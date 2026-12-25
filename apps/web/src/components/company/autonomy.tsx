import type { AutonomyScope } from "@novogent/api/schemas/autonomy";
import { useAutonomy } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Field } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";

/** How far one Bot or a lead's team decides alone, for an owner to choose. */
export function AutonomyField({ scope }: { scope: AutonomyScope }) {
  const { t } = useTranslation();
  const { ready, value, options, hint, choose } = useAutonomy(scope);
  return (
    <Field
      label={t(scope.team ? "company.autonomy.teamTitle" : "company.autonomy.title")}
      hint={hint}
    >
      {({ id, describedBy }) => (
        <Select
          id={id}
          name={scope.team ? "team-autonomy" : "bot-autonomy"}
          value={value}
          options={options}
          disabled={!ready}
          onValueChange={(next) => next && choose(next)}
          aria-describedby={describedBy}
        />
      )}
    </Field>
  );
}
