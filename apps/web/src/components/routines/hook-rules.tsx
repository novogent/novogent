import type { useHookForm } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Input } from "@novogent/ui/components/field";
import { Select } from "@novogent/ui/components/select";
import { Plus, X } from "lucide-react";
import { useId } from "react";

import { Field } from "./controls";

const TESTS = ["has", "is", "not"] as const;

/** What a call has to hold to start the routine, one condition a row, and the most runs an hour. */
export function HookRules({ form }: { form: ReturnType<typeof useHookForm> }) {
  const { t } = useTranslation();
  const rulesId = useId();
  const perHourId = useId();
  return (
    <>
      <Field
        label={t("routines.hook.sheet.rules")}
        labelId={rulesId}
        note={t("routines.hook.sheet.rulesHint")}
      >
        <div role="group" aria-labelledby={rulesId} className="space-y-2">
          {form.rules.map((rule, at) => (
            <Condition key={rule.key} rule={rule} number={at + 1} form={form} />
          ))}
          {form.addRule ? (
            <Button
              data-action="hook-add-rule"
              icon={<Plus strokeWidth={2.25} aria-hidden />}
              onClick={form.addRule}
            >
              {t("routines.hook.sheet.addRule")}
            </Button>
          ) : null}
        </div>
      </Field>
      <Field
        label={t("routines.hook.sheet.perHour")}
        labelFor={perHourId}
        note={t("routines.hook.sheet.perHourHint")}
      >
        <Input
          id={perHourId}
          data-field="hook-per-hour"
          inputMode="numeric"
          value={form.perHour}
          maxLength={4}
          autoComplete="off"
          aria-invalid={form.badRuns}
          onChange={(event) => form.setPerHour(event.target.value)}
        />
        {form.badRuns ? (
          <p role="alert" className="px-1 text-footnote text-danger">
            {t("routines.hook.sheet.perHourBad", { most: form.runsMax })}
          </p>
        ) : null}
      </Field>
    </>
  );
}

function Condition({
  rule,
  number,
  form,
}: {
  rule: ReturnType<typeof useHookForm>["rules"][number];
  number: number;
  form: ReturnType<typeof useHookForm>;
}) {
  const { t } = useTranslation();
  return (
    <fieldset data-hook-rule className="min-w-0 rounded-xl bg-fill-1 p-3">
      <legend className="sr-only">{t("routines.hook.sheet.rule", { number })}</legend>
      <div className="flex items-start gap-2">
        <div className="grid min-w-0 flex-1 gap-2 compact:grid-cols-2">
          <Input
            aria-label={t("routines.hook.sheet.field")}
            data-field="rule-field"
            value={rule.field}
            maxLength={200}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            dir="ltr"
            placeholder={t("routines.hook.sheet.fieldHint")}
            onChange={(event) => form.changeRule(rule.key, { field: event.target.value })}
            className="font-mono"
          />
          <Select
            name="hook-rule-test"
            aria-label={t("routines.hook.sheet.test")}
            value={rule.test}
            onValueChange={(test) => form.changeRule(rule.key, { test })}
            options={TESTS.map((test) => ({
              value: test,
              label: t(`routines.hook.sheet.tests.${test}`),
            }))}
          />
          <Input
            aria-label={t("routines.hook.sheet.words")}
            data-field="rule-words"
            value={rule.words}
            maxLength={2000}
            autoComplete="off"
            aria-invalid={rule.bad}
            placeholder={t("routines.hook.sheet.wordsHint")}
            onChange={(event) => form.changeRule(rule.key, { words: event.target.value })}
            className="compact:col-span-2"
          />
        </div>
        <IconButton
          size="md"
          label={t("routines.hook.sheet.dropRule", { number })}
          onClick={() => form.dropRule(rule.key)}
        >
          <X aria-hidden />
        </IconButton>
      </div>
      {rule.bad ? (
        <p role="alert" className="mt-2 px-1 text-footnote text-danger">
          {t("routines.hook.sheet.ruleBad", { count: form.valuesMax })}
        </p>
      ) : null}
    </fieldset>
  );
}
