import type { BudgetScope, BudgetState } from "@novogent/api/schemas/budget";
import {
  AMOUNT_STEP_CENTS,
  useBudgetEditor,
  useBudgetExplain,
  useBudgetTitle,
  useMoney,
  useMonthName,
  useResumeBot,
  useSigns,
  useSpentPercent,
  WARN_STEP,
  type SpendDay,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, MainAction } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { cn } from "@novogent/ui/lib/utils";
import { ArrowUpRight, Minus, Plus } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { Sheet } from "@/components/bot-page/sheet";
import { UseLimitEditor } from "@/components/company/work-limits";
import { usePlanOf } from "@/components/company/plan-use";
import { PlanLine } from "@/components/settings/plan-line";
import { Notice } from "@/components/states";

export { useBudgetTitle, useMoney, useMonthName, type SpendDay };

/**
 * How much of a budget is spent, as a bar with a tick at the warning share: `lg` is the month's
 * summary in lime, `md` a row's in the ink. Past the warning share the bar turns to the warning
 * colour, at the limit to danger.
 */
export function BudgetMeter({
  share,
  warnPercent,
  size = "md",
}: {
  share: number;
  warnPercent: number;
  size?: "md" | "lg";
}) {
  const { t } = useTranslation();
  const percent = useSpentPercent();
  const width = Math.min(100, Math.max(share > 0 ? 2 : 0, Math.round(share * 100)));
  const tone =
    share >= 1
      ? "bg-danger"
      : share * 100 >= warnPercent
        ? "bg-warning"
        : size === "lg"
          ? "bg-highlight"
          : "bg-ink";
  return (
    <span
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.round(share * 100))}
      aria-valuetext={percent(share)}
      aria-label={t("company.budget.meter")}
      className={cn(
        "relative block rounded-full bg-line",
        size === "lg" ? "h-2" : "h-1.5 overflow-hidden",
      )}
    >
      <span className={cn("block h-full rounded-full", tone)} style={{ width: `${width}%` }} />
      <span
        aria-hidden
        className={cn(
          "absolute w-0.5 rounded-full bg-ink-3",
          size === "lg" ? "-inset-y-0.75" : "inset-y-0",
        )}
        style={{ insetInlineStart: `${warnPercent}%` }}
      />
    </span>
  );
}

/** The track of a row's meter with nothing on it, for a Bot or team without a budget. */
export function NoBudgetMeter() {
  return <span aria-hidden className="block h-1.5 rounded-full bg-line opacity-35" />;
}

const RING = 2 * Math.PI * 42;

/**
 * The company's spend as a share of its limit: a lime arc around the percent on the budget's dark
 * card, the warning colour past the share it warns at and danger at the limit.
 */
export function SpendRing({
  share,
  warnPercent,
  size,
  caption,
}: {
  share: number;
  warnPercent: number;
  size: "md" | "lg";
  caption?: string;
}) {
  const { t } = useTranslation();
  const percent = useSpentPercent();
  const arc = RING * Math.min(1, Math.max(0, share));
  const tone =
    share >= 1
      ? "stroke-danger"
      : share * 100 >= warnPercent
        ? "stroke-warning"
        : "stroke-highlight";
  return (
    <span
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.round(share * 100))}
      aria-valuetext={percent(share)}
      aria-label={t("company.budget.meter")}
      className={cn(
        "relative grid flex-none place-items-center",
        size === "lg" ? "size-26" : "size-23",
      )}
    >
      <svg viewBox="0 0 100 100" aria-hidden className="absolute inset-0 size-full -rotate-90">
        <circle cx="50" cy="50" r="42" fill="none" strokeWidth="10" className="stroke-fill-3" />
        {arc > 0 ? (
          <circle
            cx="50"
            cy="50"
            r="42"
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${arc.toFixed(1)} ${RING.toFixed(1)}`}
            className={tone}
          />
        ) : null}
      </svg>
      <span aria-hidden className="relative flex flex-col items-center">
        <span className="font-heading text-headline tabular-nums">{percent(share)}</span>
        {caption ? <span className="text-caption text-ink-2">{caption}</span> : null}
      </span>
    </span>
  );
}

/** The budget's card on the page: the ink plate, so the month's figure is the first thing read. */
export const spendCardClass = "scheme-dark rounded-3xl bg-plate text-ink";

/**
 * The cost of each day as a bar on a baseline: today's in lime with an ink edge, a day without
 * spend as a stub, and the budget's daily share as a dashed line. `top` is a full bar's cost; a
 * tick at the first or last bar sits flush with the chart's edge.
 */
export function SpendBars({
  days,
  top,
  pace = null,
  label,
  ticks = [],
  className,
  barsProps,
}: {
  days: readonly SpendDay[];
  top: number;
  pace?: number | null;
  label: string;
  ticks?: readonly { at: number; label: string }[];
  className: string;
  /** Attributes for the row of bars, such as a test's hook. */
  barsProps?: Record<`data-${string}`, string | boolean>;
}) {
  const scale = top > 0 ? top : 1;
  const last = days.length - 1;
  return (
    <div className="flex flex-col gap-2">
      <div role="img" aria-label={label} className={cn("relative", className)}>
        {pace ? (
          <span
            aria-hidden
            className="absolute inset-x-0 border-t-[1.5px] border-dashed border-ink-3"
            style={{ bottom: `${Math.min(100, (pace / scale) * 100)}%` }}
          />
        ) : null}
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-line" />
        <div
          {...barsProps}
          className={cn(
            "absolute inset-0 flex items-end",
            days.length > 45 ? "gap-px" : "gap-0.5 compact:gap-1",
          )}
        >
          {days.map((day) => {
            const spent = day.cost !== null && day.cost > 0;
            return (
              <span
                key={day.day}
                title={day.title}
                className={cn(
                  "min-w-0 flex-1 rounded-t-sm",
                  day.today
                    ? "bg-highlight ring-[1.5px] ring-ink ring-inset"
                    : spent
                      ? "bg-ink"
                      : "bg-line",
                )}
                style={{
                  height: spent ? `${Math.max(3, ((day.cost ?? 0) / scale) * 100)}%` : "3px",
                }}
              />
            );
          })}
        </div>
      </div>
      {ticks.length > 0 ? (
        <div
          aria-hidden
          className="relative h-4 text-caption text-ink-3 tabular-nums compact:text-footnote"
        >
          {ticks.map((tick) => (
            <span
              key={tick.at}
              className={cn(
                "absolute whitespace-nowrap",
                tick.at > 0 && tick.at < last && "-translate-x-1/2 rtl:translate-x-1/2",
              )}
              style={
                tick.at === 0
                  ? { insetInlineStart: 0 }
                  : tick.at === last
                    ? { insetInlineEnd: 0 }
                    : { insetInlineStart: `${((tick.at + 0.5) / days.length) * 100}%` }
              }
            >
              {tick.label}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Whose budget an editor changes: the scope, the name it goes by and its mark for the panel. */
export interface BudgetSubject {
  scope: BudgetScope;
  /** The Bot's name, the team lead's, or the company's. */
  name: string;
  mark?: ReactNode;
}

/**
 * Sets, changes or removes the company's budget, a Bot's or a team's: the monthly limit with a
 * step either way, the share at which everyone is told, and what the new limit means for this
 * month's spend. The server applies a change at once, so a limit below the spend stops its Bots,
 * and every save can be undone. As the wide page's panel it says what it saved in place; in a
 * sheet it closes on a save and the toast carries the undo. Only the superadmin changes budgets:
 * anyone else reads the limit and the spend by model.
 */
export function BudgetEditor({
  state,
  subject,
  variant,
  onDone,
  focus = false,
}: {
  state: BudgetState;
  subject: BudgetSubject;
  variant: "panel" | "sheet";
  onDone?: () => void;
  /** Takes the focus into the limit, for a panel a Change button just opened. */
  focus?: boolean;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const signs = useSigns();
  const title = useBudgetTitle();
  const explain = useBudgetExplain();
  const { scope, name } = subject;
  const form = useBudgetEditor({ state, scope, stays: variant === "panel", onDone });
  const { rule, spend, amountError, warnError, warnPercent } = form;
  const [measure, setMeasure] = useState<"money" | "use">("money");
  const amountId = useId();
  const amountField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focus) amountField.current?.focus();
  }, [focus]);
  const warnId = useId();
  const amountNote = useId();
  const warnNote = useId();

  const planOf = usePlanOf(spend);
  const arrows = (step: (delta: number) => void, by: number) => (event: KeyboardEvent) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    step(event.key === "ArrowUp" ? by : -by);
  };
  const onSave = (event: FormEvent) => {
    event.preventDefault();
    form.save();
  };

  const head =
    variant === "panel" ? (
      <>
        <div className="flex items-center gap-3">
          {subject.mark}
          <div className="min-w-0">
            <h2 className="truncate font-heading text-body compact:text-title">
              {title(scope, name)}
            </h2>
            <p className="text-footnote text-ink-2 tabular-nums compact:text-subhead">
              {form.spent}
            </p>
          </div>
        </div>
        <p className="mt-3 text-footnote text-pretty text-ink-2 compact:text-subhead">
          {explain(scope, name)}
        </p>
      </>
    ) : (
      <p className="text-footnote text-ink-2 tabular-nums">{form.spent}</p>
    );

  const stopped = form.stopped ? (
    <Notice role="status" tone="warning" className="mt-3">
      {form.stopped}
    </Notice>
  ) : null;

  const preview = form.preview ? (
    <div className="mt-3.5 flex flex-col gap-1.5">
      <span aria-hidden>
        <BudgetMeter share={form.preview.share} warnPercent={form.preview.warnPercent} />
      </span>
      <span className="text-caption text-ink-2 tabular-nums compact:text-footnote">
        {form.preview.line}
      </span>
    </div>
  ) : null;

  const byModel = spend ? (
    <section className="mt-4 flex flex-col gap-1">
      <h3 className="text-caption text-ink-3 compact:text-footnote">
        {t("company.budget.sheet.byModel")}
      </h3>
      {spend.byModel.length === 0 && spend.unpriced.length === 0 && !spend.tools ? (
        <p className="text-footnote text-ink-2 compact:text-subhead">
          {t("company.budget.sheet.noSpend")}
        </p>
      ) : (
        <ul className="flex flex-col">
          {spend.byModel.map((row) => (
            <li
              key={row.model}
              className="flex min-h-7 items-center gap-3 text-footnote compact:text-subhead"
            >
              <span className="min-w-0 flex-1 truncate">{row.model}</span>
              <span className="shrink-0 text-ink-2 tabular-nums">
                {money(Math.round(row.spent * 100))}
              </span>
            </li>
          ))}
          {spend.tools ? (
            <li
              data-tool-spend
              className="flex min-h-7 items-center gap-3 text-footnote compact:text-subhead"
            >
              <span className="min-w-0 flex-1 truncate">{t("company.usage.tools")}</span>
              <span className="shrink-0 text-ink-2 tabular-nums">
                {money(Math.round(spend.tools * 100))}
              </span>
            </li>
          ) : null}
          {spend.unpriced.map(({ model, service }) => {
            const plan = planOf(service);
            return (
              <li
                key={`unpriced-${service}-${model}`}
                data-unpriced={model}
                className="flex min-h-7 items-center gap-3 text-footnote compact:text-subhead"
              >
                <span className="min-w-0 flex-1 truncate">{model}</span>
                <span className="flex min-w-0 shrink justify-end text-ink-2">
                  {plan ? (
                    <PlanLine plan={plan.plan} restingUntil={plan.restingUntil} />
                  ) : (
                    t("company.budget.sheet.notCounted")
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {spend.unpriced.length > 0 ? (
        <p className="text-caption text-pretty text-ink-2 compact:text-footnote">
          {t("company.budget.sheet.unpricedNote")}
        </p>
      ) : null}
    </section>
  ) : null;

  if (!state.canEdit)
    return (
      <div className="flex flex-col">
        {head}
        {stopped}
        <dl className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <dt className="text-caption text-ink-3 compact:text-footnote">
              {t("company.budget.sheet.amount")}
            </dt>
            <dd className="font-heading text-title tabular-nums">
              {rule ? money(rule.limitCents) : t("company.budget.none")}
            </dd>
          </div>
          {rule ? (
            <div>
              <dt className="text-caption text-ink-3 compact:text-footnote">
                {t("company.budget.sheet.warn")}
              </dt>
              <dd className="font-heading text-title tabular-nums">
                {t("company.budget.percent", { percent: rule.warnPercent })}
              </dd>
            </div>
          ) : null}
        </dl>
        {preview}
        {byModel}
        <p className="mt-4 text-caption text-pretty text-ink-3 compact:text-footnote">
          {t("company.budget.sheet.readOnly")}
        </p>
      </div>
    );

  // One frame around both editors, so the choice between them keeps its place and the focus.
  const framed = (editor: ReactNode) => (
    <div data-budget-choice="" className="flex flex-1 flex-col">
      {head}
      <Segmented<"money" | "use">
        legend={t("company.budget.limits.measure")}
        value={measure}
        onChange={setMeasure}
        className="mt-4"
        options={(["money", "use"] as const).map((value) => ({
          value,
          label: t(`company.budget.limits.${value}`),
          name: t(`company.budget.limits.${value}`),
        }))}
      />
      {editor}
    </div>
  );
  if (measure === "use")
    return framed(<UseLimitEditor state={state} scope={scope} onDone={onDone} />);

  const well =
    "relative flex h-11 min-w-0 flex-1 items-center rounded-lg bg-fill-1 focus-within:outline-2 focus-within:outline-focus-ring";
  const field =
    "h-full w-full min-w-0 bg-transparent px-9 text-center font-heading text-headline text-ink tabular-nums outline-none";
  const sign = (first: boolean) =>
    cn(
      "pointer-events-none absolute inset-y-0 flex items-center font-heading text-headline text-ink-2",
      first ? "start-4" : "end-4",
    );
  const disc = "compact:size-11";

  return framed(
    <form onSubmit={onSave} data-budget-editor="" className="flex flex-1 flex-col" noValidate>
      {stopped}
      <label htmlFor={amountId} className="mt-4 text-caption text-ink-3 compact:text-footnote">
        {t("company.budget.sheet.amount")}
      </label>
      <div className="mt-1.5 flex items-center gap-2">
        <IconButton
          variant="soft"
          tabIndex={-1}
          label={t("company.budget.sheet.less", { step: money(AMOUNT_STEP_CENTS) })}
          disabled={!form.canLower}
          onClick={() => form.stepAmount(-AMOUNT_STEP_CENTS)}
          className={disc}
        >
          <Minus aria-hidden strokeWidth={2} />
        </IconButton>
        <div className={cn(well, amountError && "outline-2 outline-danger")}>
          <span aria-hidden className={sign(signs.money.first)}>
            {signs.money.sign}
          </span>
          <input
            ref={amountField}
            id={amountId}
            name="limit"
            inputMode="decimal"
            autoComplete="off"
            value={form.amount}
            aria-describedby={amountError ? amountNote : undefined}
            aria-invalid={amountError ? true : undefined}
            onChange={(event) => form.setAmount(event.target.value)}
            onKeyDown={arrows(form.stepAmount, AMOUNT_STEP_CENTS)}
            className={field}
          />
        </div>
        <IconButton
          variant="soft"
          tabIndex={-1}
          label={t("company.budget.sheet.more", { step: money(AMOUNT_STEP_CENTS) })}
          onClick={() => form.stepAmount(AMOUNT_STEP_CENTS)}
          className={disc}
        >
          <Plus aria-hidden strokeWidth={2} />
        </IconButton>
      </div>
      {amountError ? (
        <p id={amountNote} role="alert" className="mt-1.5 text-footnote text-pretty text-danger">
          {amountError}
        </p>
      ) : null}

      <label htmlFor={warnId} className="mt-3.5 text-caption text-ink-3 compact:text-footnote">
        {t("company.budget.sheet.warn")}
      </label>
      <div className="mt-1.5 flex items-center gap-2">
        <IconButton
          variant="soft"
          tabIndex={-1}
          label={t("company.budget.sheet.warnLess", { step: WARN_STEP })}
          disabled={warnPercent <= 1}
          onClick={() => form.stepWarn(-WARN_STEP)}
          className={disc}
        >
          <Minus aria-hidden strokeWidth={2} />
        </IconButton>
        <div className={cn(well, warnError && "outline-2 outline-danger")}>
          <span aria-hidden className={sign(signs.percent.first)}>
            {signs.percent.sign}
          </span>
          <input
            id={warnId}
            name="warn"
            inputMode="numeric"
            autoComplete="off"
            value={form.warn}
            aria-describedby={warnError ? warnNote : undefined}
            aria-invalid={warnError ? true : undefined}
            onChange={(event) => form.setWarn(event.target.value)}
            onKeyDown={arrows(form.stepWarn, 1)}
            className={field}
          />
        </div>
        <IconButton
          variant="soft"
          tabIndex={-1}
          label={t("company.budget.sheet.warnMore", { step: WARN_STEP })}
          disabled={warnPercent >= 99}
          onClick={() => form.stepWarn(WARN_STEP)}
          className={disc}
        >
          <Plus aria-hidden strokeWidth={2} />
        </IconButton>
      </div>
      {warnError ? (
        <p id={warnNote} role="alert" className="mt-1.5 text-footnote text-pretty text-danger">
          {warnError}
        </p>
      ) : null}

      {preview}
      {byModel}

      <span className="min-h-3.5 flex-1" />
      {form.saved ? (
        <div
          role="status"
          data-budget-saved=""
          className="mt-4 flex min-h-12 items-center gap-2.5 rounded-3xl bg-fill-1 py-1.5 ps-3.5 pe-1.5"
        >
          <span aria-hidden className="size-2 flex-none rounded-full bg-success" />
          <span className="min-w-0 flex-1 text-footnote text-pretty compact:text-subhead">
            {form.saved}
          </span>
          <Button
            size="sm"
            busy={form.undoing}
            onClick={form.undo}
            className="bg-elevated hover:bg-elevated-hover"
          >
            {t("company.budget.sheet.undo")}
          </Button>
        </div>
      ) : (
        <div className="mt-4 flex items-center gap-2">
          <MainAction
            type="submit"
            icon={<ArrowUpRight />}
            disabled={!form.ready}
            className="h-12 flex-1 justify-between"
          >
            {form.saving ? t("company.budget.sheet.saving") : t("company.budget.sheet.save")}
          </MainAction>
          {rule ? (
            <Button
              variant="quiet"
              data-action="remove-budget"
              disabled={form.busy}
              busy={form.removing}
              onClick={form.remove}
              className="h-12"
            >
              {t("company.budget.sheet.remove")}
            </Button>
          ) : null}
        </div>
      )}
    </form>,
  );
}

/** The editor in a sheet, on a phone, where the list leaves no room for a panel beside it. */
export function BudgetSheet({
  open,
  onOpenChange,
  state,
  subject,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: BudgetState;
  subject: BudgetSubject;
}) {
  const title = useBudgetTitle();
  const explain = useBudgetExplain();
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title(subject.scope, subject.name)}
      description={explain(subject.scope, subject.name)}
    >
      <BudgetEditor
        state={state}
        subject={subject}
        variant="sheet"
        onDone={() => onOpenChange(false)}
      />
    </Sheet>
  );
}

/** Lets a Bot a budget stopped work again for the rest of the month. */
export function ResumeButton({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const resume = useResumeBot(botId, name);
  return (
    <Button
      size="sm"
      variant="primary"
      data-action="resume"
      busy={resume.isPending}
      onClick={() => resume.mutate()}
    >
      {t("company.budget.resume")}
      <span className="sr-only"> {name}</span>
    </Button>
  );
}
