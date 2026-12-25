import type { DatasetView } from "@novogent/api/schemas/data";
import { useDatasetForm } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Field } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { Switch } from "@novogent/ui/components/switch";
import { useId } from "react";

import { useBotOptions } from "@/components/bot-options";
import { Sheet } from "@/components/bot-page/sheet";
import { useRosterWords } from "@/components/roster/words";
import { useShell } from "@/components/shell/shell-context";
import { Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

/** One dataset in a sheet: what it is, and who keeps it for how long to change. */
export function DatasetSheet({
  dataset,
  open,
  onOpenChange,
}: {
  dataset: DatasetView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet
      open={open && dataset !== null}
      onOpenChange={onOpenChange}
      title={dataset?.title ?? ""}
      description={dataset?.about}
    >
      {dataset ? (
        <DatasetForm key={dataset.id} dataset={dataset} onDone={() => onOpenChange(false)} />
      ) : null}
    </Sheet>
  );
}

function DatasetForm({ dataset, onDone }: { dataset: DatasetView; onDone: () => void }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const { time } = useRosterWords();
  const botName = useBotNames();
  const form = useDatasetForm(dataset, onDone);
  const bots = useBotOptions(roster.rows.flatMap((row) => (row.bot ? [row.bot] : [])));
  const wakesHint = useId();
  const facts = [
    [t("data.sheet.place"), form.place],
    [t("data.sheet.source"), dataset.source],
    [
      t("data.sheet.freshAt"),
      dataset.found ? time(dataset.freshAt, Date.now()) : t("data.missing"),
    ],
  ];
  return (
    <form
      className="space-y-5 pt-2"
      onSubmit={(event) => {
        event.preventDefault();
        form.save();
      }}
    >
      <dl className="space-y-3">
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt className="text-footnote text-ink-2">{name}</dt>
            <dd className="text-subhead text-pretty break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {dataset.canEdit ? (
        <>
          <Field label={t("data.sheet.keeper")}>
            {({ id }) => (
              <Select
                id={id}
                name="dataset-keeper"
                value={form.keeper}
                options={bots}
                onValueChange={(next) => next && form.setKeeper(next)}
              />
            )}
          </Field>
          <Field label={t("data.sheet.valid")} hint={t("data.sheet.validHint")}>
            {({ id, describedBy }) => (
              <Select
                id={id}
                name="dataset-valid"
                value={form.valid}
                options={form.ages}
                onValueChange={(next) => form.setValid(next ?? "")}
                aria-describedby={describedBy}
              />
            )}
          </Field>
          {form.mayWake ? (
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-subhead font-medium">{t("data.sheet.wakes")}</p>
                <p id={wakesHint} className="text-footnote text-pretty text-ink-2">
                  {t("data.sheet.wakesHint")}
                </p>
              </div>
              <Switch
                id="dataset-wakes"
                label={t("data.sheet.wakes")}
                describedBy={wakesHint}
                checked={form.wakes}
                onCheckedChange={form.setWakes}
              />
            </div>
          ) : null}
          {form.failure ? <Notice tone="danger">{form.failure}</Notice> : null}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="quietDanger"
              data-action="remove-dataset"
              busy={form.removing}
              disabled={form.busy}
              onClick={form.remove}
            >
              {t("data.sheet.remove")}
            </Button>
            <Button
              type="submit"
              variant="primary"
              data-action="save-dataset"
              busy={form.saving}
              disabled={form.busy || !form.changed}
            >
              {t("data.sheet.save")}
            </Button>
          </div>
        </>
      ) : (
        <p className="text-footnote text-pretty text-ink-2">
          {t("data.sheet.readOnly", { bot: botName(dataset.keeper) })}
        </p>
      )}
    </form>
  );
}
