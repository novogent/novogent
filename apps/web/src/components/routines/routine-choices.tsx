import type { Routine } from "@novogent/api/schemas/routines";
import { useBotRoutines, useRoutineWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Field } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { Switch } from "@novogent/ui/components/switch";
import { useId } from "react";

/** One line of the routine's page that says whether a run knows the last report, with its switch. */
export function RemembersRow({
  value,
  busy,
  onChange,
}: {
  value: boolean;
  busy: boolean;
  onChange: (value: boolean) => void;
}) {
  const { t } = useTranslation();
  const note = useId();
  return (
    <div
      data-routine-remembers
      className="mt-2 flex items-center gap-3 rounded-xl bg-fill-1 py-3 ps-4 pe-2"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-footnote font-medium compact:text-subhead">
          {t("routines.detail.remembers.label")}
        </span>
        <span id={note} className="block text-caption text-pretty text-ink-2 compact:text-footnote">
          {t(value ? "routines.detail.remembers.on" : "routines.detail.remembers.off")}
        </span>
      </span>
      <Switch
        checked={value}
        busy={busy}
        label={t("routines.detail.remembers.label")}
        describedBy={note}
        onCheckedChange={onChange}
      />
    </div>
  );
}

/** Another routine of the same Bot whose newest result each run reads; a deleted one is named so. */
export function StartsFromChoice({
  routine,
  value,
  onChange,
}: {
  routine: Routine;
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const { t } = useTranslation();
  const words = useRoutineWords();
  const { data } = useBotRoutines(routine.botId);
  if (!data || data.offline.includes(routine.botId)) return null;
  const others = data.routines.filter(({ id }) => id !== routine.id);
  const gone = value !== null && !others.some(({ id }) => id === value);
  if (others.length === 0 && !gone) return null;
  return (
    <Field
      label={t("routines.detail.startsFrom.label")}
      hint={t(gone ? "routines.detail.startsFrom.goneNote" : "routines.detail.startsFrom.note")}
    >
      {({ id, describedBy }) => (
        <Select
          id={id}
          name="routine-starts-from"
          value={gone ? null : (value ?? "")}
          placeholder={t("routines.detail.startsFrom.gone")}
          onValueChange={(next) => onChange(next || null)}
          options={[
            { value: "", label: t("routines.detail.startsFrom.none") },
            ...others.map((other) => ({ value: other.id, label: words.name(other) })),
          ]}
          aria-describedby={describedBy}
        />
      )}
    </Field>
  );
}

/** Whether a run waits for something to change here, for a review of the work done here. */
export function AfterChangesChoice({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Field
      label={t("routines.detail.afterChanges.label")}
      hint={t("routines.detail.afterChanges.note")}
    >
      {({ id, describedBy }) => (
        <Select
          id={id}
          name="routine-after-changes"
          value={value ? "changes" : "always"}
          onValueChange={(next) => onChange(next === "changes")}
          options={[
            { value: "always", label: t("routines.detail.afterChanges.always") },
            { value: "changes", label: t("routines.detail.afterChanges.changes") },
          ]}
          aria-describedby={describedBy}
        />
      )}
    </Field>
  );
}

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
