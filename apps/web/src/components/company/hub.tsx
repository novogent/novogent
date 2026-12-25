import type { Bot } from "@novogent/api/schemas/bots";
import type { BlockedCard } from "@novogent/api/schemas/hub";
import {
  askStanding,
  countsUp,
  goalsOnTrack,
  goalTrend,
  groupWaits,
  type RosterRow,
} from "@novogent/core";
import {
  atWork,
  botsAtWork,
  goalShare,
  newestNumber,
  useGoalNumber,
  useGoalsState,
  useGoalWords,
  useHappened,
  useHubTally,
  useHubWaiting,
  usePutOffs,
  workingCards,
  type HubTally as Tally,
  type useHubBoard,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { buttonVariants } from "@novogent/ui/components/button";
import { cn } from "@novogent/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ChevronRight, KanbanSquare, Plus, Scale } from "lucide-react";
import type { ReactNode } from "react";

import { RequestCard } from "@/components/access/request-card";
import { BotFace } from "@/components/bot-face";
import { CardAnswer, useBlockedLine } from "@/components/company/blocked-card";
import { EscalationCard, useDecisionWords } from "@/components/company/decisions";
import { ReviewCard } from "@/components/company/review-card";
import { GoalStateMark } from "@/components/company/goal-state";
import { GoalNumbers } from "@/components/company/goals";
import { TakeoverCard } from "@/components/company/takeover-card";
import { SettledWaits } from "@/components/for-you/kept-answers";
import { Section } from "@/components/page";
import { useWaitingEntries, WaitingBotLink } from "@/components/roster/waiting";
import { useRosterWords } from "@/components/roster/words";
import { Tile } from "@/components/settings/list";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

function Quiet({ id, action, children }: { id: string; action?: ReactNode; children: ReactNode }) {
  return (
    <EmptyState id={id} action={action}>
      {children}
    </EmptyState>
  );
}

/** A line that says why a part shows less than it could, announced when it appears. */
function Status({ id, children }: { id: string; children: ReactNode }) {
  return (
    <Notice role="status" id={id}>
      {children}
    </Notice>
  );
}

/**
 * Waiting for you: each pending escalation and held draft, each Bot asking in its chat or in a
 * group, each card a Bot blocked on a person and each person asking to message a Bot. Each is
 * answered where it shows or opens where it is answered, and leaves the list once answered. With
 * `hideWhenQuiet` it shows nothing while nothing waits, as on a phone.
 */
export function HubWaiting({
  board,
  hideWhenQuiet = false,
}: {
  board: ReturnType<typeof useHubBoard>;
  hideWhenQuiet?: boolean;
}) {
  const { t } = useTranslation();
  const { roster, groups, access } = useShell();
  const { split } = usePutOffs();
  const asking = [...roster.waiting, ...groupWaits(groups.groups, roster.rows)];
  const asks = useWaitingEntries(split(asking, askStanding).here);
  const waiting = useHubWaiting({
    board,
    asks: asks.entries.length,
    access,
    loading: roster.status === "loading",
  });
  const { decisions, pending, blocked, busy, quiet, requestsUnread } = waiting;
  const botOf = (id: string | null) =>
    id ? roster.rows.find((row) => row.id === id)?.bot : undefined;
  if (hideWhenQuiet && waiting.settled) return null;

  return (
    <Section id="hub-waiting" title={t("company.hub.waiting")} aria-busy={busy}>
      {decisions.isError ? (
        <LoadError
          message={t("company.hub.waitingError")}
          retry={t("common.retry")}
          onRetry={() => void decisions.refetch()}
        />
      ) : null}
      <SettledWaits />
      {waiting.boardUnread ? <Status id="hub-board-unread">{waiting.boardUnread}</Status> : null}
      {requestsUnread ? <Status id="hub-requests-unread">{requestsUnread}</Status> : null}
      {busy && quiet ? (
        <ListSkeleton label={t("common.loading")} rows={2} />
      ) : quiet ? (
        decisions.isError || requestsUnread ? null : (
          <Quiet id="hub-waiting-empty">{t("company.hub.waitingEmpty")}</Quiet>
        )
      ) : (
        <ul className="space-y-2">
          {pending.map((view) => {
            return (
              <li key={view.id}>
                {view.kind === "takeover" ? (
                  <TakeoverCard decisionId={view.id} title={view.title} initial={view} />
                ) : view.kind === "review" ? (
                  <ReviewCard decisionId={view.id} title={view.title} initial={view} />
                ) : (
                  <EscalationCard decisionId={view.id} title={view.title} initial={view} />
                )}
              </li>
            );
          })}
          {asks.entries.map((entry) => (
            <li key={entry.card.ask.id}>
              <WaitingBotLink entry={entry} density="roomy" onAnswered={asks.answered} />
            </li>
          ))}
          {blocked.map((card) => (
            <BlockedCardItem key={card.id} card={card} bot={botOf(card.botId)} />
          ))}
          {waiting.requests.map((request) => (
            <li key={`${request.botId}:${request.platform}:${request.requestId}`}>
              <RequestCard request={request} access={access} density="roomy" />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/**
 * A card a Bot blocked on a person, with what it needs in the Bot's words. The answer goes on the
 * card as a comment in the person's name and the card goes back to its Bot.
 */
function BlockedCardItem({ card, bot }: { card: BlockedCard; bot: Bot | undefined }) {
  const blockedLine = useBlockedLine();
  return (
    <li id={`hub-card-${card.id}`} data-kind={card.kind}>
      <div className="card p-3">
        <div className="flex items-start gap-3">
          {bot ? (
            <BotFace botId={bot.id} hue={hueForBot(bot)} size={32} state="waiting" />
          ) : (
            <Tile>
              <KanbanSquare />
            </Tile>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-subhead font-medium text-pretty break-words">{card.title}</p>
            <p className="text-footnote text-pretty text-ink-2">{blockedLine(card, bot)}</p>
          </div>
        </div>
        <CardAnswer card={card} bot={bot} />
      </div>
    </li>
  );
}

/** The Bots at work now: those thinking or working in a chat, and those with a board card in hand. */
export function useAtWork(board: ReturnType<typeof useHubBoard>): RosterRow[] {
  return botsAtWork(board, useShell().roster.rows);
}

const TALLY_DOT: Record<Tally, string> = {
  working: "bg-success",
  waiting: "bg-warning",
  idle: "border-[1.5px] border-ink-2",
  offline: "bg-ink-3",
};

/**
 * Now: each Bot at work, with what it does and the board's cards it works on; each opens its chat.
 * In the wide frame it heads the side card, after how many Bots work, wait for the person and
 * idle; on a phone it shows nothing while no Bot is at work.
 */
export function HubNow({
  board,
  variant = "page",
}: {
  board: ReturnType<typeof useHubBoard>;
  variant?: "page" | "aside";
}) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const words = useRosterWords();
  const cards = workingCards(board);
  const rows = useAtWork(board);
  const tally = useHubTally(board, roster.rows);

  if (variant === "aside")
    return (
      <section
        id="hub-now"
        aria-labelledby="hub-now-title"
        aria-busy={roster.status === "loading"}
        className="flex flex-col"
      >
        <h2 id="hub-now-title" className="px-2.5 pb-2 font-heading text-body compact:text-title">
          {t("company.hub.botsNow")}
        </h2>
        {roster.status === "ready" ? (
          <ul
            aria-label={t("company.hub.tally.label")}
            className={cn(
              "mb-2 grid gap-1.5 px-1",
              tally.length === 4 ? "grid-cols-4" : "grid-cols-3",
            )}
          >
            {tally.map((cell) => (
              <li
                key={cell.kind}
                data-tally={cell.kind}
                className="flex min-w-0 flex-col gap-0.5 rounded-xl bg-fill-1 px-2.5 py-2"
              >
                <span className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className={cn("size-2 flex-none rounded-full", TALLY_DOT[cell.kind])}
                  />
                  <span className="font-heading text-headline tabular-nums">{cell.count}</span>
                </span>
                <span className="truncate text-caption text-ink-2 compact:text-footnote">
                  {t(`company.hub.tally.${cell.kind}`, { count: cell.count })}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {roster.status === "loading" ? (
          <span aria-hidden className="mx-2.5 my-2 h-10 animate-pulse rounded-xl bg-fill-1" />
        ) : roster.status === "unreachable" || roster.status === "offline" ? (
          <p
            id="hub-now-unreachable"
            role="status"
            className="px-2.5 py-2 text-footnote text-pretty text-ink-2 compact:text-subhead"
          >
            {t("company.hub.nowUnreachable")}
          </p>
        ) : rows.length === 0 ? (
          <p
            id="hub-now-empty"
            className="px-2.5 py-2 text-footnote text-pretty text-ink-2 compact:text-subhead"
          >
            {t("company.hub.nowEmpty")}
          </p>
        ) : (
          <ul>
            {rows.map((row) => {
              const card = cards.get(row.id)?.[0];
              const doing = atWork(row)
                ? words.subtitle(row.subtitle)
                : card
                  ? t("company.hub.card.onBoard", { title: card.title })
                  : words.subtitle(row.subtitle);
              return (
                <li key={row.id} data-bot={row.id}>
                  <Link
                    to="/bots/$botId"
                    params={{ botId: row.id }}
                    className="pressable flex h-14 items-center gap-3 rounded-2xl px-2.5 hover:bg-fill-1"
                  >
                    <span className="relative flex-none">
                      <BotFace
                        botId={row.id}
                        hue={hueForBot(row.bot)}
                        size={36}
                        state={atWork(row) ? row.face : "working"}
                      />
                      <span
                        aria-hidden
                        className="absolute -end-px -bottom-px size-2.75 rounded-full bg-success ring-[2.5px] ring-elevated"
                      />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-heading text-subhead compact:text-title">
                        {row.bot.name}
                      </span>
                      <span className="truncate text-footnote text-shimmer compact:text-subhead">
                        {doing}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );

  if (roster.status === "ready" && rows.length === 0) return null;

  return (
    <Section id="hub-now" title={t("company.hub.now")} aria-busy={roster.status === "loading"}>
      {roster.status === "loading" ? (
        <ListSkeleton label={t("common.loading")} rows={2} />
      ) : roster.status === "unreachable" || roster.status === "offline" ? (
        <Status id="hub-now-unreachable">{t("company.hub.nowUnreachable")}</Status>
      ) : (
        <ul className="card overflow-hidden">
          {rows.map((row, index) => {
            const doing = words.subtitle(row.subtitle);
            const extra = (cards.get(row.id) ?? []).filter(
              (card) => card.title && !doing.includes(card.title),
            );
            return (
              <li key={row.id} data-bot={row.id} className={`${index > 0 ? "hairline-t" : ""}`}>
                <Link
                  to="/bots/$botId"
                  params={{ botId: row.id }}
                  className="pressable flex min-h-15 items-center gap-3 px-4 py-2.5"
                >
                  <BotFace
                    botId={row.id}
                    hue={hueForBot(row.bot)}
                    size={36}
                    state={atWork(row) ? row.face : "working"}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-medium">{row.bot.name}</span>
                    <span className="block line-clamp-2 text-footnote break-words text-ink-2">
                      {doing}
                    </span>
                    {extra.map((card) => (
                      <span key={card.id} className="block truncate text-footnote text-ink-2">
                        {t("company.hub.card.onBoard", { title: card.title })}
                      </span>
                    ))}
                  </span>
                  <ChevronRight aria-hidden className="size-4.5 flex-none text-ink-3" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

/**
 * How goals are going on a phone: each goal this week, last week and its target, opening the Goals
 * screen. The wide frame's card is `HubGoals`.
 */
export function HubGoing() {
  const { t } = useTranslation();
  const goals = useGoalsState();
  const list = goals.data?.goals ?? [];

  return (
    <Section id="hub-going" title={t("company.hub.going")} aria-busy={goals.isPending}>
      {goals.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={2} />
      ) : goals.isError ? (
        <LoadError
          message={t("company.hub.goingError")}
          retry={t("common.retry")}
          onRetry={() => void goals.refetch()}
        />
      ) : list.length === 0 ? (
        <Quiet
          id="hub-going-empty"
          action={
            <Link
              id="hub-first-goal"
              to="/company/goals"
              search={{ add: true }}
              className={buttonVariants({ variant: "primary" })}
            >
              <Plus aria-hidden strokeWidth={2} />
              {t("company.hub.firstGoal")}
            </Link>
          }
        >
          {t("company.hub.goingEmpty")}
        </Quiet>
      ) : (
        <ul className="space-y-2">
          {list.map((goal) => (
            <li key={goal.id}>
              <Link
                to="/company/goals"
                hash={`goal-${goal.id}`}
                data-goal={goal.id}
                className="pressable block card"
              >
                <span className="flex items-start gap-3 px-4 pt-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-semibold text-pretty break-words">
                      {goal.title}
                    </span>
                    {goal.sourceFile ? (
                      <span className="block truncate text-footnote text-ink-2">
                        {t("company.goals.from", { file: goal.sourceFile })}
                      </span>
                    ) : null}
                  </span>
                  <ChevronRight aria-hidden className="mt-0.5 size-4.5 flex-none text-ink-3" />
                </span>
                <GoalNumbers goal={goal} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** A Bot's face at the start of a line of what happened; the server's own records show the scale. */
function RowFace({ botId }: { botId: string | null }) {
  const { roster } = useShell();
  const bot = botId ? roster.rows.find((row) => row.id === botId)?.bot : undefined;
  return (
    <span className="relative size-7 flex-none">
      {botId ? (
        <BotFace botId={botId} hue={bot ? hueForBot(bot) : undefined} size={28} />
      ) : (
        <span
          aria-hidden
          className="grid size-full place-items-center rounded-full bg-fill-1 text-ink-2 [&_svg]:size-3.5"
        >
          <Scale />
        </span>
      )}
    </span>
  );
}

/** The wide frame's side card: white, its heads and rows inset. */
const CARD = "flex min-w-0 flex-col card px-2 pt-4 pb-2";
const CARD_TITLE = "font-heading text-body compact:text-title";
const CARD_NOTE = "px-2.5 py-2 text-footnote text-pretty text-ink-2 compact:text-subhead";

/**
 * Goals in the wide frame: how many are on track (or rose, while none has a state), then each
 * goal's value against its target with its state, and a bar for one that counts up, opening it on
 * the Goals screen; with no goal yet, the way to set the first.
 */
export function HubGoals() {
  const { t } = useTranslation();
  const number = useGoalNumber();
  const words = useGoalWords();
  const goals = useGoalsState();
  const list = goals.data?.goals ?? [];
  const judged = goalsOnTrack(list);
  const rising = list.filter((goal) => goalTrend(goal) === "up").length;

  return (
    <section
      id="hub-going"
      aria-labelledby="hub-going-title"
      aria-busy={goals.isPending}
      className={cn(CARD, "flex-1 px-4.5 pb-4")}
    >
      <Link
        to="/company/goals"
        className="pressable -mx-2 -mt-1 mb-2 flex min-h-9 items-center gap-2.5 rounded-xl px-2 focus-visible:outline-offset-0"
      >
        <span id="hub-going-title" className={cn(CARD_TITLE, "min-w-0 flex-1")}>
          {t("company.goalsRow")}
        </span>
        {judged ? (
          <span className="text-footnote text-ink-2 compact:text-subhead">
            {t("company.goalsRowOnTrack", { count: judged.judged, onTrack: judged.onTrack })}
          </span>
        ) : rising > 0 ? (
          <span className="flex items-center gap-1 text-footnote text-ink-2 compact:text-subhead">
            <ArrowUpRight aria-hidden strokeWidth={2} className="size-3.5 flex-none text-ink" />
            {t("company.hub.goalsRising", { count: rising })}
          </span>
        ) : null}
        <span
          aria-hidden
          className="grid size-8 flex-none place-items-center rounded-full bg-fill-1"
        >
          <ChevronRight className="size-4" strokeWidth={1.8} />
        </span>
      </Link>
      {goals.isPending ? (
        <span aria-hidden className="h-16 animate-pulse rounded-xl bg-fill-1" />
      ) : goals.isError ? (
        <p role="status" className="text-footnote text-pretty text-ink-2 compact:text-subhead">
          {t("company.hub.goingError")}
        </p>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-start gap-2.5">
          <p
            id="hub-going-empty"
            className="text-footnote text-pretty text-ink-2 compact:text-subhead"
          >
            {t("company.hub.goingEmpty")}
          </p>
          <Link
            id="hub-first-goal"
            to="/company/goals"
            search={{ add: true }}
            className={buttonVariants({ variant: "primary", size: "sm" })}
          >
            <Plus aria-hidden strokeWidth={2} />
            {t("company.hub.firstGoal")}
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {list.map((goal) => {
            const value = newestNumber(goal)?.value ?? null;
            const share = goalShare(goal);
            return (
              <li key={goal.id}>
                <Link
                  to="/company/goals"
                  hash={`goal-${goal.id}`}
                  data-goal={goal.id}
                  className="pressable flex flex-col gap-1.25 rounded-lg"
                >
                  <span className="flex items-baseline gap-2">
                    <span className="min-w-0 flex-1 truncate text-footnote compact:text-subhead">
                      {goal.title}
                    </span>
                    <span className="text-caption text-ink-2 tabular-nums compact:text-footnote">
                      {goal.kind === null
                        ? t("company.goalValue", {
                            value: value === null ? t("company.goals.notRead") : number(value),
                            target: number(goal.target),
                            unit: goal.unit,
                          })
                        : value === null
                          ? t("company.goals.notRead")
                          : words.value(goal, value)}
                    </span>
                    {countsUp(goal) ? (
                      <span className="w-8.5 text-end font-heading text-footnote tabular-nums compact:text-subhead">
                        {share === null
                          ? null
                          : t("company.budget.percent", { percent: Math.round(share * 100) })}
                      </span>
                    ) : null}
                  </span>
                  {goal.kind || goal.standing ? (
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-caption text-ink-2 compact:text-footnote">
                        {goal.kind ? words.good(goal) : null}
                      </span>
                      {goal.standing ? <GoalStateMark standing={goal.standing} /> : null}
                    </span>
                  ) : null}
                  {countsUp(goal) ? (
                    <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-line">
                      <span
                        className="block h-full rounded-full bg-ink"
                        style={{ width: `${Math.min(100, Math.round((share ?? 0) * 100))}%` }}
                      />
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/**
 * The side card of the wide Company page: where the Bots stand and which of them work now, then the
 * latest decisions made and reports published, each opening its page.
 */
export function HubAside({ board }: { board: ReturnType<typeof useHubBoard> }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const { busy, unread, lines } = useHappened(useBotNames(), useRosterWords().time);

  return (
    <aside aria-label={t("company.hub.happening")} className={cn(CARD, "flex-1")}>
      <HubNow board={board} variant="aside" />
      <span aria-hidden className="mx-2.5 mt-2 mb-3 h-px bg-line" />
      <section aria-labelledby="hub-recent" aria-busy={busy} className="flex flex-col">
        <h2 id="hub-recent" className={cn(CARD_TITLE, "px-2.5 pb-1")}>
          {t("company.hub.recent")}
        </h2>
        {busy ? (
          <span aria-hidden className="mx-2.5 my-2 h-24 animate-pulse rounded-xl bg-fill-1" />
        ) : lines.length === 0 ? (
          <p className={CARD_NOTE}>
            {t(unread ? "company.hub.recentError" : "company.hub.recentEmpty")}
          </p>
        ) : (
          <ol>
            {lines.map((line) => {
              const body = (
                <>
                  <RowFace botId={line.botId} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-footnote compact:text-subhead">
                      {line.kind === "decision" ? words.title(line.view) : line.report.title}
                    </span>
                    <span className="truncate text-caption text-ink-3 tabular-nums compact:text-footnote">
                      {line.meta}
                    </span>
                  </span>
                </>
              );
              const row =
                "pressable flex min-h-12.5 items-center gap-3 rounded-2xl px-2.5 hover:bg-fill-1";
              return (
                <li key={line.key}>
                  {line.kind === "decision" ? (
                    <Link
                      to="/company/decisions/$decisionId"
                      params={{ decisionId: line.view.id }}
                      className={row}
                    >
                      {body}
                    </Link>
                  ) : (
                    <Link
                      to="/company/reports/$reportId"
                      params={{ reportId: line.report.id }}
                      className={row}
                    >
                      {body}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </aside>
  );
}
