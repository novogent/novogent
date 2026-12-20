import type { Bot } from "@novogent/api/schemas/bots";
import type { DecisionView } from "@novogent/api/schemas/company";
import type { BlockedCard, HubBoard, WorkingCard } from "@novogent/api/schemas/hub";
import type { ReportSummary } from "@novogent/api/schemas/reports";
import { orgTree, runningReview, type OrgBranch, type RosterRow } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Textarea } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Blocks,
  Brain,
  ClipboardList,
  ChevronRight,
  FileText,
  KanbanSquare,
  LayoutTemplate,
  Network,
  Plus,
  Scale,
  ScrollText,
  Send,
  Target,
  Wallet,
} from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { RequestCard } from "@/components/access/request-card";
import { AppIcon } from "@/components/apps/app-icon";
import { BotFace } from "@/components/bot-face";
import { useMoney } from "@/components/company/budget";
import { usePlanRow } from "@/components/company/company-plan";
import { EscalationCard, useDecisionWords } from "@/components/company/decisions";
import { useCounts } from "@/components/company/headcount";
import { MemberMark } from "@/components/company/organization";
import { ReviewCard } from "@/components/company/review-card";
import { GoalNumbers, useGoalNumber } from "@/components/company/goals";
import { TakeoverCard } from "@/components/company/takeover-card";
import { FaceRow } from "@/components/group/faces";
import { Section } from "@/components/page";
import { useWaitingEntries, WaitingBotLink } from "@/components/roster/waiting";
import { useRosterWords } from "@/components/roster/words";
import { Tile } from "@/components/settings/list";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, ListSkeleton, LoadError, Notice } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";
import { client, orpc } from "@/utils/orpc";

// The Hub (ADR-024) reads and never stores: decisions, goals and the Bots' live state come from
// their own queries, which the app frame keeps live, and Hermes's board is read again every 15 s.
const BOARD_REFRESH_MS = 15_000;

/** The cards blocked on a person and the cards Bots work on now, from Hermes's board. */
export function useHubBoard() {
  return useQuery({
    ...orpc.hub.board.queryOptions(),
    refetchInterval: BOARD_REFRESH_MS,
    meta: { ownErrorState: true },
  });
}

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
 * Waiting for you: each pending escalation and held draft, each Bot asking in its chat, each card a
 * Bot blocked on a person and each person asking to message a Bot. Each is answered where it shows
 * or opens where it is answered, and leaves the list once answered. With `hideWhenQuiet` it shows
 * nothing while nothing waits, as on a phone.
 */
export function HubWaiting({
  board,
  hideWhenQuiet = false,
}: {
  board: ReturnType<typeof useHubBoard>;
  hideWhenQuiet?: boolean;
}) {
  const { t } = useTranslation();
  const { roster, access } = useShell();
  const asks = useWaitingEntries(roster.waiting);
  const decisions = useQuery({
    ...orpc.company.decisions.queryOptions({ input: { status: "pending", limit: 100 } }),
    meta: { ownErrorState: true },
  });
  const botOf = (id: string | null) =>
    id ? roster.rows.find((row) => row.id === id)?.bot : undefined;
  const pending = decisions.data?.decisions ?? [];
  const blocked = board.data?.blocked ?? [];
  const busy = decisions.isPending || board.isPending || roster.status === "loading";
  const quiet =
    pending.length === 0 &&
    asks.entries.length === 0 &&
    blocked.length === 0 &&
    access.requests.length === 0;
  const boardUnread = board.data !== undefined && !board.data.boardRead;
  if (hideWhenQuiet && quiet && !busy && !decisions.isError && !boardUnread) return null;

  return (
    <Section id="hub-waiting" title={t("company.hub.waiting")} aria-busy={busy}>
      {decisions.isError ? (
        <LoadError
          message={t("company.hub.waitingError")}
          retry={t("common.retry")}
          onRetry={() => void decisions.refetch()}
        />
      ) : null}
      {board.data && !board.data.boardRead ? (
        <Status id="hub-board-unread">{t("company.hub.boardUnread")}</Status>
      ) : null}
      {busy && quiet ? (
        <ListSkeleton label={t("common.loading")} rows={2} />
      ) : quiet ? (
        decisions.isError ? null : (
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
          {access.requests.map((request) => (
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
  const { t } = useTranslation();
  const words = useRosterWords();
  const queryClient = useQueryClient();
  const fieldId = useId();
  const [text, setText] = useState("");
  const drop = () => {
    queryClient.setQueryData(orpc.hub.board.queryKey(), (old: HubBoard | undefined) =>
      old ? { ...old, blocked: old.blocked.filter((each) => each.id !== card.id) } : old,
    );
    void queryClient.invalidateQueries({ queryKey: orpc.hub.board.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.goals.state.key() });
  };
  const answer = useMutation({
    mutationFn: (value: string) => client.hub.answerCard({ id: card.id, text: value }),
    onSuccess: () => {
      drop();
      toast(bot ? t("company.hub.card.sent", { bot: bot.name }) : t("company.hub.card.sentNobody"));
    },
    onError: (error) => {
      if (
        error instanceof ORPCError &&
        (error.code === "CARD_MOVED" || error.code === "NOT_FOUND")
      ) {
        drop();
        toast(t("company.hub.card.moved"));
      } else toast.error(t("company.hub.card.failed"));
    },
  });
  const value = text.trim();
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (value && !answer.isPending) answer.mutate(value);
  };
  const line = [
    bot?.name ?? card.botId ?? t("company.hub.card.nobody"),
    t(`company.hub.card.kind.${card.kind}`),
    card.since === null ? null : words.time(card.since, Date.now()),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li id={`hub-card-${card.id}`} data-kind={card.kind}>
      <form onSubmit={onSubmit} className="card p-3">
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
            <p className="text-footnote text-pretty text-ink-2">{line}</p>
          </div>
        </div>
        {card.reason ? (
          <blockquote className="mt-3 rounded-lg bg-fill-2 px-3 py-2 text-subhead text-pretty break-words whitespace-pre-wrap select-text">
            {card.reason}
          </blockquote>
        ) : null}
        <label htmlFor={fieldId} className="sr-only">
          {t("company.hub.card.answerLabel", { title: card.title })}
        </label>
        <div className="mt-3 flex items-end gap-2">
          <Textarea
            id={fieldId}
            name="card-answer"
            rows={2}
            maxLength={2000}
            value={text}
            placeholder={t("company.hub.card.placeholder")}
            onChange={(event) => setText(event.target.value)}
            className="min-h-12 flex-1 bg-bg py-2.5"
          />
          <Button
            type="submit"
            variant="primary"
            data-action="answer-card"
            disabled={!value}
            busy={answer.isPending}
            icon={<Send aria-hidden strokeWidth={2} />}
          >
            {t("company.hub.card.send")}
          </Button>
        </div>
      </form>
    </li>
  );
}

const AT_WORK: ReadonlySet<RosterRow["face"]> = new Set(["thinking", "working"]);

/** The board's cards each Bot works on now, by Bot. */
function workingCards(board: ReturnType<typeof useHubBoard>): Map<string, WorkingCard[]> {
  const cards = new Map<string, WorkingCard[]>();
  for (const card of board.data?.working ?? [])
    if (card.botId) cards.set(card.botId, [...(cards.get(card.botId) ?? []), card]);
  return cards;
}

/** The Bots at work now: those thinking or working in a chat, and those with a board card in hand. */
export function useAtWork(board: ReturnType<typeof useHubBoard>): RosterRow[] {
  const { roster } = useShell();
  const cards = workingCards(board);
  return roster.rows.filter((row) => AT_WORK.has(row.face) || cards.has(row.id));
}

/**
 * Now: each Bot at work, with what it does and the board's cards it works on; each opens its chat.
 * In the wide frame it heads the side card of what happens at the company, one line per Bot; on a
 * phone it shows nothing while no Bot is at work.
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

  if (variant === "aside")
    return (
      <section
        id="hub-now"
        aria-labelledby="hub-now-title"
        aria-busy={roster.status === "loading"}
        className="flex flex-col"
      >
        <h2 id="hub-now-title" className="px-2.5 pb-1 font-heading text-body compact:text-title">
          {t("company.hub.now")}
        </h2>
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
              const doing = AT_WORK.has(row.face)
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
                        state={AT_WORK.has(row.face) ? row.face : "working"}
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
                    state={AT_WORK.has(row.face) ? row.face : "working"}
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
 * How goals are going: each goal this week, last week and its target, opening the Goals screen. In
 * the wide frame it is the Goals card among the company's areas, one line and bar per goal.
 */
export function HubGoing({ variant = "page" }: { variant?: "page" | "area" }) {
  const { t } = useTranslation();
  const goals = useQuery({ ...orpc.goals.state.queryOptions(), meta: { ownErrorState: true } });
  const list = goals.data?.goals ?? [];

  if (variant === "area") return <GoalsArea goals={goals} />;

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

const AREA = "flex min-w-0 flex-col gap-2.5 card px-4.5 py-4";

/** An area card's head: its icon on a grey tile, its name and one line, and the way in. */
function AreaHead({
  icon,
  title,
  subtitle,
  titleId,
}: {
  icon: ReactNode;
  title: string;
  subtitle: ReactNode;
  titleId?: string;
}) {
  return (
    <span className="flex items-center gap-3">
      <span
        aria-hidden
        className="grid size-10 flex-none place-items-center rounded-lg bg-fill-1 [&_svg]:size-5"
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span id={titleId} className="font-heading text-body compact:text-title">
          {title}
        </span>
        <span className="truncate text-footnote text-ink-2 compact:text-subhead">{subtitle}</span>
      </span>
      <span aria-hidden className="grid size-8 flex-none place-items-center rounded-full bg-fill-1">
        <ArrowUpRight className="size-4" strokeWidth={1.8} />
      </span>
    </span>
  );
}

type AreaTo =
  | "/company/decisions"
  | "/company/organization"
  | "/company/reports"
  | "/company/budget"
  | "/company/policy"
  | "/company/memory"
  | "/company/views"
  | "/company/apps"
  | "/company/plan"
  | "/company/templates";

/** One of the company's areas as a card that opens its page, named by its head line. */
function Area({
  id,
  to,
  icon,
  title,
  subtitle,
  className,
  children,
}: {
  className?: string;
  id: string;
  to: AreaTo;
  icon: ReactNode;
  title: string;
  subtitle: string;
  children?: ReactNode;
}) {
  return (
    <Link
      id={id}
      to={to}
      aria-label={subtitle ? `${title}: ${subtitle}` : title}
      className={cn(AREA, "pressable hover:bg-elevated-hover", className)}
    >
      <AreaHead icon={icon} title={title} subtitle={subtitle} />
      {children}
    </Link>
  );
}

/** A Bot's face at a row's start, with a dot in its colour at the corner when it says something. */
function RowFace({
  botId,
  size,
  dot,
}: {
  botId: string | null;
  size: 24 | 28;
  dot?: "warning" | "success";
}) {
  const { roster } = useShell();
  const bot = botId ? roster.rows.find((row) => row.id === botId)?.bot : undefined;
  return (
    <span className={cn("relative flex-none", size === 28 ? "size-7" : "size-6")}>
      {botId ? (
        <BotFace botId={botId} hue={bot ? hueForBot(bot) : undefined} size={size} />
      ) : (
        <span
          aria-hidden
          className="grid size-full place-items-center rounded-full bg-fill-1 text-ink-2 [&_svg]:size-3.5"
        >
          <Scale />
        </span>
      )}
      {dot ? (
        <span
          aria-hidden
          className={cn(
            "absolute -end-px -bottom-px size-2.25 rounded-full ring-[2.5px] ring-elevated",
            dot === "warning" ? "bg-warning" : "bg-success",
          )}
        />
      ) : null}
    </span>
  );
}

/** Monday 00:00 of this week in the reader's time, where "this week" starts. */
function weekStart(now: number): number {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return day.getTime();
}

function usePendingDecisions() {
  return useQuery({
    ...orpc.company.decisions.queryOptions({ input: { status: "pending", limit: 100 } }),
    meta: { ownErrorState: true },
  });
}

function useSettledDecisions() {
  return useQuery({
    ...orpc.company.decisions.queryOptions({ input: { status: "settled", limit: 100 } }),
    meta: { ownErrorState: true },
  });
}

/** Decisions: the newest waiting for a person, and how many were made this week and by whom. */
function DecisionsArea() {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const pending = usePendingDecisions();
  const settled = useSettledDecisions();
  const waiting = pending.data?.decisions ?? [];
  const count = pending.data?.decisions.length;
  const since = weekStart(Date.now());
  const week = (settled.data?.decisions ?? []).filter(
    (view) => (view.settledAt ?? view.createdAt) >= since,
  );
  const byBots = week.filter((view) => view.kind === "decision").length;

  return (
    <Area
      id="company-decisions"
      to="/company/decisions"
      icon={<Scale />}
      title={t("company.decisionsRow")}
      subtitle={
        count === undefined
          ? ""
          : count === 0
            ? t("company.decisionsRowNone")
            : t("company.decisionsRowWaiting", { count })
      }
    >
      {waiting.length > 0 ? (
        <span className="flex flex-col">
          {waiting.slice(0, 3).map((view) => (
            <span key={view.id} className="flex h-8.5 items-center gap-2.5">
              <RowFace botId={view.bot} size={28} dot="warning" />
              <span className="min-w-0 flex-1 truncate text-footnote compact:text-subhead">
                {words.title(view)}
              </span>
            </span>
          ))}
        </span>
      ) : null}
      {week.length > 0 ? (
        <span className="text-caption text-pretty text-ink-3 compact:text-footnote">
          {byBots > 0
            ? t("company.hub.decidedWeekBots", { count: week.length, bots: byBots })
            : t("company.hub.decidedWeek", { count: week.length })}
        </span>
      ) : null}
    </Area>
  );
}

/** Goals: when they were last measured, and each goal's value against its target as a bar. */
function GoalsArea({ goals }: { goals: ReturnType<typeof useGoalsState> }) {
  const { t, i18n } = useTranslation();
  const number = useGoalNumber();
  const list = goals.data?.goals ?? [];
  const measured = list.reduce((at, goal) => Math.max(at, goal.thisWeek?.at ?? 0), 0);
  const weekday = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, {
    weekday: "long",
  });
  const subtitle = goals.isPending
    ? ""
    : list.length === 0
      ? t("company.goalsRowNone")
      : measured > 0
        ? t("company.goalsMeasured", { when: weekday.format(measured) })
        : t("company.goalsNotMeasured");

  return (
    <section
      id="hub-going"
      aria-labelledby="hub-going-title"
      aria-busy={goals.isPending}
      className={AREA}
    >
      <Link
        id="company-goals"
        to="/company/goals"
        className="pressable -m-1 rounded-2xl p-1 focus-visible:outline-offset-0"
      >
        <AreaHead
          icon={<Target />}
          title={t("company.goalsRow")}
          subtitle={subtitle}
          titleId="hub-going-title"
        />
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
        <ul className="flex flex-col gap-1.75">
          {list.map((goal) => {
            const value = goal.thisWeek?.value ?? null;
            const share = value !== null && goal.target > 0 ? value / goal.target : null;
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
                      {t("company.goalValue", {
                        value: value === null ? t("company.goals.notRead") : number(value),
                        target: number(goal.target),
                        unit: goal.unit,
                      })}
                    </span>
                    <span className="w-8.5 text-end font-heading text-footnote tabular-nums compact:text-subhead">
                      {share === null
                        ? null
                        : t("company.budget.percent", { percent: Math.round(share * 100) })}
                    </span>
                  </span>
                  <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-line">
                    <span
                      className="block h-full rounded-full bg-ink"
                      style={{ width: `${Math.min(100, Math.round((share ?? 0) * 100))}%` }}
                    />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function useGoalsState() {
  return useQuery({ ...orpc.goals.state.queryOptions(), meta: { ownErrorState: true } });
}

/** How many Bots stand under a branch of the chart, at any depth. */
function botsUnder(branch: OrgBranch): number {
  return branch.reports.reduce(
    (sum, report) => sum + (report.member.kind === "bot" ? 1 : 0) + botsUnder(report),
    0,
  );
}

/** The member of the chart with the most Bots under them, and how many; null when none has any. */
export function largestTeam(
  branches: readonly OrgBranch[],
): { name: string; count: number } | null {
  let best: { name: string; count: number } | null = null;
  const visit = (branch: OrgBranch) => {
    const count = botsUnder(branch);
    if (count > (best?.count ?? 0)) best = { name: branch.member.name, count };
    branch.reports.forEach(visit);
  };
  branches.forEach(visit);
  return best;
}

/** Every Bot under a branch of the chart, at any depth, by profile name. */
function botIdsUnder(branch: OrgBranch): string[] {
  return branch.reports.flatMap((report) => [
    ...(report.member.kind === "bot" ? [report.member.ref] : []),
    ...botIdsUnder(report),
  ]);
}

/** Organization: the top of the chart and who reports to it, a Bot's team as its faces. */
function OrganizationArea() {
  const { t } = useTranslation();
  const { roster } = useShell();
  const chart = useQuery({
    ...orpc.organization.chart.queryOptions(),
    meta: { ownErrorState: true },
  });
  const counts = useCounts(true);
  const tops = orgTree(chart.data?.members ?? []);
  const botOf = (ref: string) => roster.rows.find((row) => row.id === ref)?.bot;
  const titleOf = (member: OrgBranch["member"]) =>
    member.title ?? (member.superadmin ? t("company.organization.owner") : null);
  const top = tops[0];
  const reports = top?.reports ?? [];
  const teams = reports.filter((report) => report.reports.length > 0).slice(0, 2);
  const alone = reports.filter((report) => report.reports.length === 0).slice(0, 2);
  // Bots that report to nobody stand beside the top, not under it: a lead with its team's faces,
  // the rest as one line of faces.
  const looseTops = tops.slice(1).filter((branch) => branch.member.kind === "bot");
  const looseTeams = looseTops
    .filter((branch) => branch.reports.length > 0)
    .slice(0, Math.max(0, 2 - teams.length));
  const loose = looseTops.filter((branch) => !looseTeams.includes(branch));

  const name = (branch: OrgBranch, strong: boolean) => (
    <>
      <MemberMark member={branch.member} bot={botOf(branch.member.ref)} />
      {/* The title gives way before the name when the faces need the room. */}
      <span
        className={cn(
          "max-w-2/3 min-w-0 shrink-0 truncate text-footnote compact:text-subhead",
          strong && "font-medium",
        )}
      >
        {branch.member.name}
      </span>
      {titleOf(branch.member) ? (
        <span className="min-w-0 truncate text-caption text-ink-3 compact:text-footnote">
          {titleOf(branch.member)}
        </span>
      ) : null}
    </>
  );

  return (
    <Area
      id="company-organization"
      to="/company/organization"
      icon={<Network />}
      title={t("company.organizationRow")}
      subtitle={counts ?? ""}
    >
      {top ? (
        <span className="flex flex-col gap-1.5">
          <span className="flex min-w-0 items-center gap-2.5">{name(top, true)}</span>
          {teams.map((team) => (
            <span
              key={team.member.key}
              className="ms-3.25 flex min-w-0 items-center gap-2.5 border-s-[1.5px] border-line ps-3.5"
            >
              {name(team, true)}
              <span className="flex-1" />
              <StackedFaces ids={botIdsUnder(team)} max={6} />
            </span>
          ))}
          {alone.length > 0 ? (
            <span className="ms-3.25 flex min-w-0 items-center gap-2.5 border-s-[1.5px] border-line ps-3.5">
              {alone.map((member) => (
                <span key={member.member.key} className="flex min-w-0 items-center gap-2.5">
                  {name(member, false)}
                </span>
              ))}
            </span>
          ) : null}
          {looseTeams.map((team) => (
            <span key={team.member.key} className="flex min-w-0 items-center gap-2.5">
              {name(team, true)}
              <span className="flex-1" />
              <StackedFaces ids={botIdsUnder(team)} max={6} />
            </span>
          ))}
          {loose.length > 0 ? (
            <span className="flex min-w-0 items-center gap-2.5">
              <StackedFaces ids={loose.map((branch) => branch.member.ref)} max={6} />
              <span className="min-w-0 truncate text-caption text-ink-3 compact:text-footnote">
                {t("company.botCount", { count: loose.length })}
              </span>
            </span>
          ) : null}
        </span>
      ) : null}
    </Area>
  );
}

/** Bots' faces side by side, up to `max` of them. */
export function StackedFaces({ ids, max }: { ids: readonly string[]; max: number }) {
  const { roster } = useShell();
  const faces = ids.slice(0, max).map((id) => {
    const bot = roster.rows.find((row) => row.id === id)?.bot;
    return { id, hue: bot ? hueForBot(bot) : undefined };
  });
  return <FaceRow faces={faces} size={24} />;
}

function useLatestReports() {
  return useQuery({
    ...orpc.reports.state.queryOptions({ input: { limit: 7 } }),
    meta: { ownErrorState: true },
  });
}

/** Reports: a review being written now, then the newest two, each with its Bot and when. */
function ReportsArea() {
  const { t } = useTranslation();
  const words = useRosterWords();
  const { roster } = useShell();
  const writing = runningReview(roster.rows);
  const reports = useLatestReports();
  const latest = reports.data?.reports ?? [];
  const now = Date.now();

  return (
    <Area
      id="company-reports"
      to="/company/reports"
      icon={<FileText />}
      title={t("company.reportsRow")}
      subtitle={
        !reports.data
          ? ""
          : latest[0]
            ? t("company.reportsRowLatest", { title: latest[0].title })
            : t("company.reportsRowNone")
      }
    >
      {writing || latest.length > 0 ? (
        <span className="flex flex-col">
          {writing ? (
            <span data-writing={writing.review} className="flex h-8 items-center gap-2.5">
              <RowFace botId={writing.bot.id} size={28} />
              <span className="min-w-0 flex-1 truncate text-footnote text-shimmer compact:text-subhead">
                {t(`company.reportsAreaWriting.${writing.review}`)}
              </span>
            </span>
          ) : null}
          {latest.slice(0, 2).map((report) => (
            <span key={report.id} className="flex h-8 items-center gap-2.5">
              <RowFace botId={report.botId} size={28} />
              <span className="min-w-0 flex-1 truncate text-footnote compact:text-subhead">
                {report.title}
              </span>
              <span className="flex-none text-caption text-ink-3 tabular-nums compact:text-footnote">
                {words.time(report.at, now)}
              </span>
            </span>
          ))}
        </span>
      ) : null}
    </Area>
  );
}

/** Budget: whether any Bot stopped, the three that spent most this month and what the rest did. */
function BudgetArea() {
  const { t } = useTranslation();
  const money = useMoney();
  const botName = useBotNames();
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const bots = [...(budget.data?.bots ?? [])]
    .filter((bot) => bot.spent > 0)
    .sort((a, b) => b.spent - a.spent);
  const stopped = budget.data?.bots.filter((bot) => bot.stoppedBy !== null).length ?? 0;
  const top = bots[0]?.spent ?? 0;
  const rest = bots.slice(3);
  const restCents = Math.round(rest.reduce((sum, bot) => sum + bot.spent, 0) * 100);

  return (
    <Area
      id="company-budget"
      to="/company/budget"
      icon={<Wallet />}
      title={t("company.budgetRow")}
      subtitle={
        !budget.data
          ? ""
          : stopped > 0
            ? t("company.budgetRowStopped", { count: stopped })
            : t("company.budgetRowCalm")
      }
    >
      {bots.length > 0 ? (
        <span className="flex flex-col gap-1.5">
          {bots.slice(0, 3).map((bot) => (
            <span key={bot.botId} className="flex items-center gap-2.5">
              <RowFace botId={bot.botId} size={24} />
              <span className="w-14 flex-none truncate text-footnote compact:text-subhead">
                {botName(bot.botId)}
              </span>
              <span aria-hidden className="block h-1 flex-1 overflow-hidden rounded-full bg-line">
                <span
                  className="block h-full rounded-full bg-ink"
                  style={{ width: `${top > 0 ? Math.round((bot.spent / top) * 100) : 0}%` }}
                />
              </span>
              <span className="w-14 flex-none text-end font-heading text-footnote tabular-nums compact:text-subhead">
                {money(Math.round(bot.spent * 100))}
              </span>
            </span>
          ))}
        </span>
      ) : null}
      {rest.length > 0 ? (
        <span className="text-caption text-pretty text-ink-3 compact:text-footnote">
          {t("company.budgetRowOthers", { count: rest.length, spent: money(restCents) })}
        </span>
      ) : null}
    </Area>
  );
}

/** Policy: the limit a Bot spends alone, the topics that always go to a person, and who changed it. */
function PolicyArea() {
  const { t } = useTranslation();
  const money = useMoney();
  const words = useRosterWords();
  const policy = useQuery({ ...orpc.company.policy.queryOptions(), meta: { ownErrorState: true } });
  const view = policy.data;
  const on = view?.policy.closedList.filter((item) => item.on) ?? [];

  return (
    <Area
      id="company-policy"
      to="/company/policy"
      icon={<ScrollText />}
      title={t("company.policy.title")}
      subtitle={view ? t("company.policyLimit", { limit: money(view.policy.spendLimitCents) }) : ""}
    >
      {view ? (
        <span className="flex flex-col gap-2">
          <span className="text-footnote text-ink-2 compact:text-subhead">
            {on.length === 0
              ? t("company.policyTopicsNone")
              : t("company.policyTopics", { count: on.length })}
          </span>
          {on.length > 0 ? (
            <span className="flex flex-wrap gap-1.5">
              {on.map((item) => (
                <span
                  key={item.id}
                  className="inline-flex h-6.5 max-w-full items-center rounded-full bg-fill-1 px-2.5 text-caption font-medium compact:text-footnote"
                >
                  <span className="truncate">
                    {item.text === null
                      ? t(`company.policy.closed.topics.${item.id}.title`)
                      : item.text}
                  </span>
                </span>
              ))}
            </span>
          ) : null}
        </span>
      ) : null}
      {view?.updatedAt ? (
        <span className="text-caption text-ink-3 compact:text-footnote">
          {view.updatedBy
            ? t("company.policy.changedBy", {
                name: view.updatedBy,
                when: words.time(view.updatedAt, Date.now()),
              })
            : t("company.policy.changedBySomeone", {
                when: words.time(view.updatedAt, Date.now()),
              })}
        </span>
      ) : null}
    </Area>
  );
}

/**
 * The company's areas in the wide frame, two to a row: each card says where the area stands and
 * opens its page.
 */
export function HubAreas() {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-2 content-start gap-2.5">
      <DecisionsArea />
      <HubGoing variant="area" />
      <OrganizationArea />
      <ReportsArea />
      <BudgetArea />
      <PolicyArea />
      <Area
        id="company-memory"
        to="/company/memory"
        icon={<Brain />}
        title={t("memory.company.row")}
        subtitle={t("memory.company.rowDetail")}
      />
      <ViewsArea />
      <AppsArea />
      <PlanArea />
    </div>
  );
}

/** How many apps the Apps card names; the rail and the Apps page list every one. */
const APPS_SHOWN = 6;

/** Apps: the web apps Bots published for the company, each named with its icon (ADR-028). */
function AppsArea() {
  const { t } = useTranslation();
  const apps = useQuery({ ...orpc.apps.list.queryOptions(), meta: { ownErrorState: true } });
  const list = apps.data ?? [];
  return (
    <Area
      id="company-apps"
      to="/company/apps"
      icon={<Blocks />}
      title={t("apps.title")}
      subtitle={list.length > 0 ? t("apps.count", { count: list.length }) : t("apps.rowDetail")}
      className="col-span-2"
    >
      {list.length > 0 ? (
        <span className="flex flex-wrap gap-1.5">
          {list.slice(0, APPS_SHOWN).map((app) => (
            <span
              key={app.name}
              className="inline-flex h-7 max-w-48 items-center gap-1.5 rounded-full bg-fill-1 px-2.5 text-caption"
            >
              <AppIcon mask={app.iconMask} className="size-3.5" />
              <span className="truncate">{app.title}</span>
            </span>
          ))}
        </span>
      ) : null}
    </Area>
  );
}

/** The company's plan and where it stands, or the ready-made companies it starts from. */
function PlanArea() {
  const { to, title, line } = usePlanRow();
  return (
    <Area
      id="company-plan"
      to={to}
      icon={<ClipboardList />}
      title={title}
      subtitle={line}
      className="col-span-2"
    />
  );
}

/** Views: how many pages Bots registered to draw results that come back. */
function ViewsArea() {
  const { t } = useTranslation();
  const views = useQuery({ ...orpc.views.list.queryOptions(), meta: { ownErrorState: true } });
  const count = views.data?.length ?? 0;
  return (
    <Area
      id="company-views"
      to="/company/views"
      icon={<LayoutTemplate />}
      title={t("views.title")}
      subtitle={count > 0 ? t("views.count", { count }) : t("views.rowDetail")}
    />
  );
}

/** One line of what happened: a settled decision or a published report, newest first. */
type Happened =
  | { kind: "decision"; at: number; view: DecisionView }
  | { kind: "report"; at: number; report: ReportSummary };

/**
 * The side card of the wide Company page: the Bots at work now, then the latest decisions made
 * and reports published, each opening its page.
 */
export function HubAside({ board }: { board: ReturnType<typeof useHubBoard> }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const time = useRosterWords().time;
  const botName = useBotNames();
  const settled = useSettledDecisions();
  const reports = useLatestReports();
  const now = Date.now();
  const lines: Happened[] = [
    ...(settled.data?.decisions ?? []).map((view) => ({
      kind: "decision" as const,
      at: view.settledAt ?? view.createdAt,
      view,
    })),
    ...(reports.data?.reports ?? []).map((report) => ({
      kind: "report" as const,
      at: report.at,
      report,
    })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 7);
  const busy = settled.isPending || reports.isPending;

  return (
    <aside aria-label={t("company.hub.happening")} className="flex flex-col card px-2 pt-4 pb-2">
      <HubNow board={board} variant="aside" />
      <span aria-hidden className="mx-2.5 mt-2 mb-3 h-px bg-line" />
      <section aria-labelledby="hub-recent" aria-busy={busy} className="flex flex-col">
        <h2 id="hub-recent" className="px-2.5 pb-1 font-heading text-body compact:text-title">
          {t("company.hub.recent")}
        </h2>
        {busy ? (
          <span aria-hidden className="mx-2.5 my-2 h-24 animate-pulse rounded-xl bg-fill-1" />
        ) : lines.length === 0 ? (
          <p className="px-2.5 py-2 text-footnote text-pretty text-ink-2 compact:text-subhead">
            {t("company.hub.recentEmpty")}
          </p>
        ) : (
          <ol>
            {lines.map((line) => {
              const bot = line.kind === "decision" ? line.view.bot : line.report.botId;
              const who =
                line.kind === "report"
                  ? botName(line.report.botId)
                  : line.view.bot
                    ? botName(line.view.bot)
                    : (line.view.settledBy?.name ?? line.view.actor.name);
              const when = time(line.at, now);
              // The server's own records carry no name, so they show only when.
              const meta = !who
                ? when
                : line.kind === "decision" &&
                    line.view.kind === "decision" &&
                    line.view.actor.kind === "bot"
                  ? t("company.hub.decided", { name: who, when })
                  : t("company.hub.by", { name: who, when });
              const body = (
                <>
                  <RowFace botId={bot} size={28} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-footnote compact:text-subhead">
                      {line.kind === "decision" ? words.title(line.view) : line.report.title}
                    </span>
                    <span className="truncate text-caption text-ink-3 tabular-nums compact:text-footnote">
                      {meta}
                    </span>
                  </span>
                </>
              );
              const row =
                "pressable flex min-h-12.5 items-center gap-3 rounded-2xl px-2.5 hover:bg-fill-1";
              return (
                <li
                  key={`${line.kind}:${line.kind === "decision" ? line.view.id : line.report.id}`}
                >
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
      <span className="min-h-2 flex-1" />
      <Link
        to="/company/decisions"
        className="pressable mx-0.5 mt-1 flex h-10 items-center justify-center gap-1.5 rounded-full bg-fill-1 text-footnote font-medium hover:bg-fill-2 compact:text-subhead"
      >
        {t("company.hub.allDecisions")}
        <ArrowRight aria-hidden className="size-4" strokeWidth={1.8} />
      </Link>
    </aside>
  );
}
