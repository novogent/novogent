import type { UsageWindow } from "@novogent/api/schemas/budget";
import type { CardView } from "@novogent/api/schemas/board";
import type { WorkLine } from "@novogent/api/schemas/work-cost";
import type { ListedRun, Routine } from "@novogent/api/schemas/routines";
import {
  costSomething,
  errorCodeOf,
  useAskWhy,
  useBotCosts,
  useCardCost,
  useCostWords,
  useRoutineCost,
  useRoutineWords,
  useWorkCost,
  useWorkUsage,
  useWorkUsageWords,
  type WorkRow,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";

import { BotFace } from "@/components/bot-face";
import { useBotRights } from "@/components/bot-page/rights";
import { LinkRow, ListGroup, Row } from "@/components/settings/list";
import { useShell } from "@/components/shell/shell-context";
import { ListSkeleton, LoadError } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

/**
 * Opens the Bot's chat with the question why this cost so much in the composer, unsent; nothing for
 * a person who has no chat of their own with the Bot.
 */
function AskWhy({
  kind,
  name,
  cost,
  botId,
  className,
}: {
  kind: "routine" | "card" | "group";
  name: string;
  cost: WorkLine;
  botId: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const question = useAskWhy();
  const botName = useBotNames();
  const { may } = useBotRights(botId);
  if (!costSomething(cost) || !may("message")) return null;
  return (
    <Link
      to="/bots/$botId"
      params={{ botId }}
      search={{ text: question(kind, name, cost) }}
      data-action="ask-why"
      title={t("company.usage.work.askNamed", { bot: botName(botId) })}
      className={cn(buttonVariants({ size: "sm" }), className)}
    >
      {t("company.usage.work.ask")}
    </Link>
  );
}

/** What a routine cost over 30 days, read again often while a run goes. */
export function useCostOfRoutine(botId: string, id: string, live: boolean) {
  const read = useWorkCost({ kind: "routine", botId, id }, { live });
  return { read, words: useRoutineCost(read.data) };
}

/** A routine's cost over 30 days, its runs and what one takes, as a tile of its page. */
export function RoutineCost({ routine, live }: { routine: Routine; live: boolean }) {
  const { t } = useTranslation();
  const { name } = useRoutineWords();
  const { read, words } = useCostOfRoutine(routine.botId, routine.id, live);
  return (
    <div
      id="routine-cost"
      aria-busy={read.isPending || undefined}
      className="col-span-full flex min-w-0 items-center gap-3 rounded-xl bg-fill-1 px-4 py-3.5"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-caption text-ink-3 compact:text-footnote">
          {t("company.usage.work.routineCost")}
        </span>
        <span data-cost className="font-heading text-title tabular-nums">
          {read.isError ? t("company.usage.work.loadError") : (words?.total ?? "\u00a0")}
        </span>
        {words?.note ? (
          <span className="text-caption text-ink-2 tabular-nums compact:text-footnote">
            {words.note}
          </span>
        ) : null}
      </div>
      {read.data ? (
        <AskWhy
          kind="routine"
          name={name(routine)}
          cost={read.data.total}
          botId={routine.botId}
          className="bg-elevated hover:bg-elevated-hover"
        />
      ) : null}
    </div>
  );
}

/** What one run cost, for the line under its name; nothing when no model was called. */
export function RunCost({ run }: { run: ListedRun }) {
  const { words } = useCostOfRoutine(run.botId, run.routineId, run.outcome === "running");
  const cost = words?.ofRuns([run.id]);
  return cost ? <span data-run-cost> · {cost}</span> : null;
}

/** A card's cost, its time at work and its time waiting in one line; nothing before work began. */
export function CardCost({ card }: { card: CardView }) {
  const { t } = useTranslation();
  const cost = useWorkCost({ kind: "card", id: card.id }, { live: card.status === "running" });
  const line = useCardCost(cost.data);
  if (!cost.data || !line) return null;
  return (
    <div id="card-cost" className="mt-3 flex items-center gap-3">
      <p className="min-w-0 flex-1 text-footnote text-pretty text-ink-2 tabular-nums compact:text-subhead">
        <span className="sr-only">{t("company.usage.work.cardCost")}: </span>
        {line}
      </p>
      {card.botId ? (
        <AskWhy kind="card" name={card.title} cost={cost.data.total} botId={card.botId} />
      ) : null}
    </div>
  );
}

/** What a project's cards cost together, after its count of cards. */
export function ProjectCost({ id }: { id: string }) {
  const words = useCostWords();
  const cost = useWorkCost({ kind: "project", id });
  if (!cost.data || !costSomething(cost.data.total)) return null;
  return <span data-project-cost> · {words.cost(cost.data.total)}</span>;
}

/** What a group cost, one bar per Bot; nothing before a Bot answered in it. */
export function GroupCost({ id, name }: { id: string; name: string }) {
  const { t } = useTranslation();
  const { rows } = useShell().roster;
  const cost = useWorkCost({ kind: "group", id });
  if (!cost.data || !costSomething(cost.data.total)) return null;
  const { total, byBot } = cost.data;
  const asked = byBot.find(({ botId }) =>
    rows.some((row) => row.id === botId && row.can.message),
  )?.botId;
  return (
    <div id="group-cost" className="flex flex-col gap-3">
      <BotBars cost={cost.data} title={t("company.usage.work.groupCost")} />
      {asked ? (
        <AskWhy kind="group" name={name} cost={total} botId={asked} className="self-start" />
      ) : null}
    </div>
  );
}

function BotBars({ cost, title }: { cost: Parameters<typeof useBotCosts>[0]; title: string }) {
  const words = useCostWords();
  const bots = useBotCosts(cost, useBotNames());
  return (
    <ListGroup title={title} aside={words.cost(cost.total)}>
      {bots.map((bot) => (
        <li
          key={bot.botId ?? "others"}
          data-bot-cost={bot.botId ?? "others"}
          className="flex min-h-13 items-center gap-3 px-4 py-2 not-first:separator-t"
        >
          {bot.botId ? <BotFace botId={bot.botId} size={28} /> : null}
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-3">
              <span className="min-w-0 flex-1 truncate text-subhead">{bot.name}</span>
              <span className="shrink-0 text-footnote text-ink-2 tabular-nums">{bot.cost}</span>
            </span>
            <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-fill-2">
              <span
                className="block h-full rounded-full bg-ink"
                style={{ width: `${Math.max(2, bot.share * 100)}%` }}
              />
            </span>
            <span className="mt-1 block truncate text-caption text-ink-2 tabular-nums">
              {bot.tokens}
            </span>
          </span>
        </li>
      ))}
    </ListGroup>
  );
}

/** Where a piece of work opens. */
export function placeOf({ kind, botId, id }: NonNullable<WorkRow["opens"]>) {
  if (kind === "card" && id) return { to: "/board/$cardId", params: { cardId: id } } as const;
  if (kind === "group" && id) return { to: "/groups/$groupId", params: { groupId: id } } as const;
  if (kind === "routine" && id)
    return {
      to: "/bots/$botId/routines/$routineId",
      params: { botId, routineId: id },
    } as const;
  return {
    to: "/bots/$botId",
    params: { botId },
    search: kind === "topic" && id ? { topic: id } : {},
  } as const;
}

/**
 * A period's usage by kind of work and its ten costliest pieces, each opening what it was; nothing
 * for a person who may not see the company's costs.
 */
export function UsageByWork({ days }: { days: UsageWindow }) {
  const { t } = useTranslation();
  const usage = useWorkUsage(days);
  if (usage.isPending) return <ListSkeleton label={t("common.loading")} rows={4} />;
  if (errorCodeOf(usage.error) === "FORBIDDEN") return null;
  if (usage.isError)
    return (
      <LoadError
        message={t("company.usage.work.loadError")}
        retry={t("common.retry")}
        onRetry={() => void usage.refetch()}
      />
    );
  return <ByWork usage={usage.data} />;
}

function ByWork({ usage }: { usage: Parameters<typeof useWorkUsageWords>[0] }) {
  const { t } = useTranslation();
  const words = useWorkUsageWords(usage, useBotNames());
  return (
    <>
      <ListGroup
        title={t("company.usage.work.byKind")}
        footer={[t("company.usage.work.byKindFooter"), words.deleted].filter(Boolean).join(" ")}
      >
        {words.kinds.map(({ key, title, subtitle, detail }) => (
          <Row
            key={key}
            id={`usage-kind-${key}`}
            title={title}
            subtitle={subtitle}
            detail={detail}
          />
        ))}
      </ListGroup>
      {words.top.length > 0 ? (
        <ListGroup title={t("company.usage.work.top")}>
          {words.top.map(({ key, title, subtitle, detail, opens }) =>
            opens ? (
              <LinkRow
                key={key}
                id={`usage-work-${key}`}
                title={title}
                subtitle={subtitle}
                detail={detail}
                {...placeOf(opens)}
              />
            ) : (
              <Row
                key={key}
                id={`usage-work-${key}`}
                title={title}
                subtitle={subtitle}
                detail={detail}
              />
            ),
          )}
        </ListGroup>
      ) : null}
    </>
  );
}
