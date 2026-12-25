import type { BudgetScope, BudgetState } from "@novogent/api/schemas/budget";
import type { WorkLimits } from "@novogent/api/schemas/work-limits";
import { STARTS_STEP, useStartsLimit, useUseLimit, useWorkLimits } from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button, IconButton, MainAction } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { Switch } from "@novogent/ui/components/switch";
import { cn } from "@novogent/ui/lib/utils";
import { ArrowUpRight, Minus, Plus } from "lucide-react";
import { useId, type FormEvent, type ReactNode } from "react";

import { ListSkeleton, LoadError, Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

const LABEL = "text-caption text-ink-3 compact:text-footnote";

/** A share of a limit used, the ink until it is full and then danger. */
function UseMeter({ share, line }: { share: number; line: string }) {
  const width = Math.min(100, Math.max(share > 0 ? 2 : 0, Math.round(share * 100)));
  return (
    <div className="mt-3.5 flex flex-col gap-1.5">
      <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-line">
        <span
          className={cn("block h-full rounded-full", share >= 1 ? "bg-danger" : "bg-ink")}
          style={{ width: `${width}%` }}
        />
      </span>
      <span className="text-caption text-ink-2 tabular-nums compact:text-footnote">{line}</span>
    </div>
  );
}

/** The limits once they are read, or what stands in their place. */
function Limits({ children }: { children: (limits: WorkLimits) => ReactNode }) {
  const { t } = useTranslation();
  const limits = useWorkLimits();
  if (limits.data) return children(limits.data);
  if (limits.isError)
    return (
      <LoadError
        message={t("company.budget.limits.loadError")}
        retry={t("common.retry")}
        onRetry={() => void limits.refetch()}
      />
    );
  return <ListSkeleton label={t("common.loading")} rows={2} />;
}

/** The limit on what a Bot, a team or the workspace uses, in the budget's editor. */
export function UseLimitEditor(props: {
  state: BudgetState;
  scope: BudgetScope;
  onDone?: (() => void) | undefined;
}) {
  return <Limits>{(limits) => <UseLimitForm limits={limits} {...props} />}</Limits>;
}

function UseLimitForm({
  limits,
  state,
  scope,
  onDone,
}: {
  limits: WorkLimits;
  state: BudgetState;
  scope: BudgetScope;
  onDone?: (() => void) | undefined;
}) {
  const { t, i18n } = useTranslation();
  const botName = useBotNames();
  const form = useUseLimit({ limits, state, scope }, onDone);
  const onSave = (event: FormEvent) => {
    event.preventDefault();
    form.save();
  };
  return (
    <form onSubmit={onSave} data-use-limit="" className="flex flex-1 flex-col">
      <p className="mt-3 text-footnote text-pretty text-ink-2 compact:text-subhead">
        {t("company.budget.limits.explain")}
      </p>
      {form.reached ? (
        <Notice role="status" tone="warning" className="mt-3">
          {form.reached}
        </Notice>
      ) : null}
      {limits.unread.length > 0 ? (
        <Notice role="status" tone="warning" className="mt-3">
          {t("company.budget.limits.unread", {
            bots: joinList(limits.unread.map(botName), i18n.language),
          })}
        </Notice>
      ) : null}
      <span aria-hidden className={cn(LABEL, "mt-4")}>
        {t("company.budget.limits.period")}
      </span>
      <Segmented
        legend={t("company.budget.limits.period")}
        value={form.period}
        onChange={form.setPeriod}
        className="mt-1.5"
        options={(["day", "week"] as const).map((value) => ({
          value,
          label: t(`company.budget.limits.${value}`),
          name: t(`company.budget.limits.${value}`),
        }))}
      />
      <span aria-hidden className={cn(LABEL, "mt-3.5")}>
        {t("company.budget.limits.amount")}
      </span>
      <div className="mt-1.5 flex items-center gap-2">
        <IconButton
          variant="soft"
          label={t("company.budget.limits.less")}
          disabled={!form.canLower}
          onClick={() => form.move(-1)}
          className="compact:size-11"
        >
          <Minus aria-hidden strokeWidth={2} />
        </IconButton>
        <p aria-live="polite" className="min-w-0 flex-1 text-center">
          <span className="block font-heading text-subhead text-pretty">{form.line}</span>
          <span className="block text-caption text-ink-2 tabular-nums compact:text-footnote">
            {form.tokens}
          </span>
        </p>
        <IconButton
          variant="soft"
          label={t("company.budget.limits.more")}
          onClick={() => form.move(1)}
          className="compact:size-11"
        >
          <Plus aria-hidden strokeWidth={2} />
        </IconButton>
      </div>
      {form.share !== null && form.used ? <UseMeter share={form.share} line={form.used} /> : null}
      <span className="min-h-3.5 flex-1" />
      <div className="mt-4 flex items-center gap-2">
        <MainAction
          type="submit"
          icon={<ArrowUpRight />}
          disabled={!form.ready}
          className="h-12 flex-1 justify-between"
        >
          {t(form.saving ? "company.budget.limits.saving" : "company.budget.limits.save")}
        </MainAction>
        {form.rule ? (
          <Button
            variant="quiet"
            data-action="remove-limit"
            disabled={form.saving}
            onClick={form.remove}
            className="h-12"
          >
            {t("company.budget.limits.remove")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

/** How often work may start in 24 hours without a person, on the budget page. */
export function StartsLimit({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <section
      id="starts-limit"
      aria-label={t("company.budget.limits.starts")}
      className={cn("card flex flex-col px-4 pt-3.5 pb-4 compact:px-5", className)}
    >
      <Limits>{(limits) => <StartsForm limits={limits} />}</Limits>
      <p className="mt-2 text-footnote text-pretty text-ink-2">
        {t("company.budget.limits.startsExplain")}
      </p>
    </section>
  );
}

function StartsForm({ limits }: { limits: WorkLimits }) {
  const { t } = useTranslation();
  const form = useStartsLimit(limits);
  const field = useId();
  const note = useId();
  const onSave = (event: FormEvent) => {
    event.preventDefault();
    if (form.ready) form.save();
  };
  return (
    <form onSubmit={onSave} noValidate>
      <div className="flex min-h-11 items-center gap-3">
        <h2 className="min-w-0 flex-1 font-heading text-body compact:text-title">
          {t("company.budget.limits.starts")}
        </h2>
        <Switch
          checked={form.on}
          onCheckedChange={form.turn}
          busy={form.saving}
          label={t("company.budget.limits.startsOn")}
        />
      </div>
      {form.reached ? (
        <Notice role="status" tone="warning" className="mt-2">
          {form.reached}
        </Notice>
      ) : null}
      {form.share === null ? (
        <p className="text-footnote text-ink-2 tabular-nums">{form.used}</p>
      ) : (
        <UseMeter share={form.share} line={form.used} />
      )}
      {form.on ? (
        <>
          <label htmlFor={field} className={cn(LABEL, "mt-3.5 block")}>
            {t("company.budget.limits.startsAmount")}
          </label>
          <div className="mt-1.5 flex max-w-96 items-center gap-2">
            <IconButton
              variant="soft"
              tabIndex={-1}
              label={t("company.budget.limits.less")}
              disabled={!form.canLower}
              onClick={() => form.move(-1)}
              className="compact:size-11"
            >
              <Minus aria-hidden strokeWidth={2} />
            </IconButton>
            <input
              id={field}
              name="starts"
              inputMode="numeric"
              autoComplete="off"
              step={STARTS_STEP}
              value={form.text}
              aria-invalid={form.error ? true : undefined}
              aria-describedby={form.error ? note : undefined}
              onChange={(event) => form.setText(event.target.value)}
              className={cn(
                "h-11 min-w-0 flex-1 rounded-lg bg-fill-1 text-center font-heading text-headline text-ink tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-focus-ring",
                form.error && "outline-2 outline-danger",
              )}
            />
            <IconButton
              variant="soft"
              tabIndex={-1}
              label={t("company.budget.limits.more")}
              onClick={() => form.move(1)}
              className="compact:size-11"
            >
              <Plus aria-hidden strokeWidth={2} />
            </IconButton>
            <Button type="submit" variant="primary" disabled={!form.ready} busy={form.saving}>
              {t("company.budget.limits.save")}
            </Button>
          </div>
          {form.error ? (
            <p id={note} role="alert" className="mt-1.5 text-footnote text-pretty text-danger">
              {form.error}
            </p>
          ) : null}
        </>
      ) : null}
    </form>
  );
}
