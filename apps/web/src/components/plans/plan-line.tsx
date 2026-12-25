import type { Bot } from "@novogent/api/schemas/bots";
import type { PlanPart, WorkPlan } from "@novogent/api/schemas/work-plans";
import { canResumePlan, canStopPlan, planDone } from "@novogent/core";
import { useChangePlan, usePlanOfStep, usePlanOrder } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { Check, ChevronDown, ListTree } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { useBoardBots } from "@/components/board/live";

const TONE: Partial<Record<PlanPart["state"], string>> = {
  done: "border-success bg-success",
  running: "border-success bg-success",
  blocked: "border-warning bg-warning",
  failed: "border-danger bg-danger",
};

function PartRow({
  part,
  bot,
  current,
}: {
  part: PlanPart;
  bot: Bot | undefined;
  current: boolean;
}) {
  const { t } = useTranslation();
  const name = bot?.name ?? t(part.botId ? "work.plan.someone" : "work.plan.nobody");
  return (
    <li data-part={part.number} data-state={part.state}>
      <Link
        to="/board/$cardId"
        params={{ cardId: part.cardId }}
        aria-current={current ? "true" : undefined}
        className={cn(
          "flex min-h-11 items-start gap-2.5 rounded-lg px-2 py-2 hover:bg-fill-2",
          current && "bg-fill-2",
        )}
      >
        <span
          aria-hidden
          className="w-4 shrink-0 text-end text-footnote leading-6 text-ink-2 tabular-nums"
        >
          {part.number}
        </span>
        {bot ? (
          <BotFace
            botId={bot.id}
            hue={hueForBot(bot)}
            size={24}
            state={part.state === "running" ? "working" : "idle"}
          />
        ) : (
          <span aria-hidden className="size-6 shrink-0 rounded-full bg-fill-2" />
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-subhead break-words">
            {part.step ? <span className="font-medium">{part.step} · </span> : null}
            {part.title}
          </span>
          <span className="block text-footnote text-ink-2">
            {name} · {t(`work.plan.states.${part.state}`)}
            {part.after.length > 0 && part.state === "later"
              ? ` · ${t("work.plan.after", { numbers: part.after.join(", ") })}`
              : null}
          </span>
          {part.result ? (
            <span className="mt-0.5 line-clamp-2 block text-footnote text-pretty break-words text-ink-2">
              {part.result}
            </span>
          ) : null}
        </span>
      </Link>
    </li>
  );
}

/** The steps of a kind of work as a line of dots with their names; it wraps on a phone. */
function Path({ parts }: { parts: readonly PlanPart[] }) {
  const { t } = useTranslation();
  return (
    <ol className="flex flex-wrap gap-x-3 gap-y-1.5 px-3 pb-2">
      {parts.map((part) => (
        <li
          key={part.cardId}
          data-dot={part.state}
          className="flex items-center gap-1.5 text-footnote text-ink-2"
        >
          <span
            aria-hidden
            className={cn(
              "grid size-3 shrink-0 place-items-center rounded-full border-[1.5px]",
              TONE[part.state] ?? "border-ink-3",
              part.state === "running" && "motion-safe:animate-pulse",
            )}
          >
            {part.state === "done" ? <Check className="size-2.5 text-bg" strokeWidth={3} /> : null}
          </span>
          <span className={part.state === "running" ? "font-medium text-ink" : undefined}>
            {part.step ?? part.title}
          </span>
          <span className="sr-only">{t(`work.plan.states.${part.state}`)}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Work handed over in parts, as one line: who does it in what order and how much is done. It opens
 * to the numbered parts, and Stop and Resume act on the whole. `cardId` marks the card it stands on.
 */
export function PlanLine({ plan, cardId }: { plan: WorkPlan; cardId?: string }) {
  const { t } = useTranslation();
  const { bots } = useBoardBots();
  const order = usePlanOrder();
  const change = useChangePlan();
  const [open, setOpen] = useState(false);
  const listId = useId();
  const { parts } = plan;
  const botOf = (id: string | null) => bots.find((bot) => bot.id === id);
  const nameOf = (id: string | null) =>
    botOf(id)?.name ?? t(id ? "work.plan.someone" : "work.plan.nobody");
  const act = (to: "stop" | "resume") => (
    <Button
      size="sm"
      variant={to === "resume" ? "primary" : "secondary"}
      data-action={`${to}-plan`}
      aria-label={t(`work.plan.${to}Label`, { title: plan.title })}
      disabled={change.isPending}
      onClick={() => change.mutate({ plan, to })}
    >
      {t(`work.plan.${to}`)}
    </Button>
  );
  return (
    <section
      data-plan={plan.id}
      aria-label={t("work.plan.label")}
      className="max-w-full rounded-xl bg-fill-1"
    >
      <button
        type="button"
        data-action="open-plan"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center gap-3 rounded-xl py-2 ps-2 pe-3 text-start"
      >
        <span className="grid size-8 flex-none place-items-center rounded-md bg-accent-soft text-accent">
          <ListTree aria-hidden className="size-4" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-subhead font-medium break-words">{plan.title}</span>
          <span className="block text-footnote text-ink-2">
            {order(parts, nameOf)},{" "}
            <span className="tabular-nums">
              {t("work.plan.done", { done: planDone(parts), total: parts.length })}
            </span>
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            "size-4 shrink-0 text-ink-2 motion-safe:transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      {plan.kind ? <Path parts={parts} /> : null}
      <div id={listId} hidden={!open} className="px-1 pb-2">
        <ol className="flex flex-col">
          {parts.map((part) => (
            <PartRow
              key={part.cardId}
              part={part}
              bot={botOf(part.botId)}
              current={part.cardId === cardId}
            />
          ))}
        </ol>
        {plan.hidden > 0 ? (
          <p className="px-2 py-1 text-footnote text-ink-2">
            {t("work.plan.hidden", { count: plan.hidden })}
          </p>
        ) : null}
        {canStopPlan(parts) || canResumePlan(parts) ? (
          <div className="flex flex-wrap justify-end gap-2 px-2 pt-2">
            {canStopPlan(parts) ? act("stop") : null}
            {canResumePlan(parts) ? act("resume") : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** The plan a Bot's step in a chat handed over; `fallback` until it is read, or when none is there. */
export function StepPlan({
  botId,
  title,
  at,
  fallback,
}: {
  botId: string;
  title: string | null;
  at?: number;
  fallback: ReactNode;
}) {
  const { data } = usePlanOfStep(botId, title, at);
  return data ? <PlanLine plan={data} /> : fallback;
}
