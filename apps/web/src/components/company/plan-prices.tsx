import { usePlanPriceForm, usePlanPrices, type PlanLine } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui/components/button";
import { Select } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";
import { useId, useState } from "react";

/** What the plans cost each month, beside the estimated spend; no budget counts it. */
export function PlanPrices({ canEdit, className }: { canEdit: boolean; className?: string }) {
  const { t } = useTranslation();
  const plans = usePlanPrices(canEdit);
  const [editing, setEditing] = useState<string | null>(null);
  if (plans.length === 0) return null;
  return (
    <section
      id="plan-prices"
      aria-label={t("company.budget.plans.title")}
      className={cn("card px-4 pt-3.5 pb-4 compact:px-5", className)}
    >
      <h2 className="font-heading text-body compact:text-title">
        {t("company.budget.plans.title")}
      </h2>
      <ul className="mt-1">
        {plans.map((plan) => (
          <li key={plan.service} data-plan={plan.service}>
            {editing === plan.service ? (
              <PriceForm plan={plan} onDone={() => setEditing(null)} />
            ) : (
              <div className="flex min-h-11 items-center gap-3">
                <span className="min-w-0 flex-1 truncate text-subhead">{plan.name}</span>
                {plan.words ? (
                  <span className="text-footnote text-ink-2 tabular-nums">
                    {t("company.budget.plans.monthly", { price: plan.words })}
                  </span>
                ) : null}
                {canEdit ? (
                  <Button
                    size="sm"
                    data-action="edit-plan"
                    onClick={() => setEditing(plan.service)}
                  >
                    {t(plan.price ? "company.budget.plans.change" : "company.budget.plans.set")}
                    <span className="sr-only"> {plan.name}</span>
                  </Button>
                ) : null}
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-footnote text-pretty text-ink-2">
        {t("company.budget.plans.footer")}
      </p>
    </section>
  );
}

function PriceForm({ plan, onDone }: { plan: PlanLine; onDone: () => void }) {
  const { t } = useTranslation();
  const form = usePlanPriceForm(plan, onDone);
  const field = useId();
  const said = useId();
  return (
    <form
      noValidate
      className="py-2"
      onSubmit={(event) => {
        event.preventDefault();
        form.save();
      }}
    >
      <label htmlFor={field} className="text-footnote text-ink-2">
        {t("company.budget.plans.amount", { name: plan.name })}
      </label>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <input
          id={field}
          name="amount"
          inputMode="decimal"
          autoComplete="off"
          value={form.text}
          aria-invalid={form.error ? true : undefined}
          aria-describedby={form.error ? said : undefined}
          onChange={(event) => form.setText(event.target.value)}
          className="h-11 w-28 flex-none rounded-lg bg-fill-1 text-center text-body text-ink tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-focus-ring"
        />
        <Select
          name="currency"
          aria-label={t("company.budget.plans.currency")}
          value={form.currency}
          options={form.currencies}
          onValueChange={form.setCurrency}
          className="w-28"
        />
        <Button type="submit" variant="primary" disabled={form.error !== null} busy={form.saving}>
          {t("company.budget.plans.save")}
        </Button>
        <Button variant="quiet" disabled={form.saving} onClick={onDone}>
          {t("company.budget.plans.cancel")}
        </Button>
      </div>
      {form.error ? (
        <p id={said} role="alert" className="mt-1 text-footnote text-danger">
          {form.error}
        </p>
      ) : null}
    </form>
  );
}
