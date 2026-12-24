import type { Bot } from "@novogent/api/schemas/bots";
import { FROM_NOW_ON, OWN_ANSWER, type DecisionView } from "@novogent/api/schemas/company";
import {
  allowsFromNowOn,
  answeredInOwnWords,
  dateFormat,
  decisionAmount,
  decisionState,
  optionLabel,
  reversalOptions,
  sendWays,
  sentUnder,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, buttonVariants } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { FilterPills } from "@novogent/ui/components/filter-pills";
import { SearchField } from "@novogent/ui/components/search-field";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  ListChecks,
  MessageSquare,
  Monitor,
  PencilLine,
  Scale,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { useBotRights } from "@/components/bot-page/rights";
import { Markdown } from "@/components/chat/markdown";
// The open decision draws these two kinds with their own cards, which read this file's words in
// turn; the cycle is safe because neither side touches the other while its module loads.
import { ReviewCard } from "@/components/company/review-card";
import { TakeoverCard } from "@/components/company/takeover-card";
import { refreshDecisionLists } from "@novogent/core/queries";
import { ruleAsker, ruleChange, RuleChangeText } from "@/components/company/rule-change";
import { useRuleError } from "@/components/company/rule-sheet";
import { useBotSection } from "@/components/for-you/ask-card";
import { useRosterWords } from "@/components/roster/words";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { sessionQuery } from "@/lib/session";
import { useBotNames } from "@/lib/use-bot-names";
import { client, orpc } from "@/utils/orpc";

/** Whether an escalation holds one of Novogent's actions, which runs once an owner allows it. */
const holdsAction = (view: Pick<DecisionView, "kind" | "data">) =>
  view.kind === "escalation" && Boolean(view.data?.action);

/** The name of the action an escalation holds, as the API spells it. */
const actionName = (view: Pick<DecisionView, "data">): string => {
  const action = view.data?.action;
  return typeof action === "object" && action !== null && "name" in action
    ? String(action.name)
    : "";
};

/** The words for each kind of sending command the plugin names (hermes-plugin/sends.py). */
const COMMAND_WAYS = {
  "terminal:himalaya": "himalaya",
  "terminal:gmail": "gmail",
  "terminal:calendar": "calendar",
  "terminal:xurl-post": "xurlPost",
  "terminal:xurl-dm": "xurlDm",
  "terminal:imsg": "imsg",
  "terminal:hermes-send": "hermesSend",
  "terminal:sms": "sms",
  "terminal:call": "call",
} as const;
const isCommandWay = (way: string): way is keyof typeof COMMAND_WAYS =>
  Object.hasOwn(COMMAND_WAYS, way);

/** A week, in milliseconds: a deadline nearer than this reads as its weekday. */
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * A decision's words in the person's language: its title, where it stands, the line a list row
 * shows under it, and when things happen.
 */
export function useDecisionWords() {
  const { t, i18n } = useTranslation();
  const words = useRosterWords();
  const botName = useBotNames();
  const session = useQuery({ ...sessionQuery, meta: { ownErrorState: true } });
  const me = session.data?.user.id ?? null;
  const language = i18n.language;
  return useMemo(() => {
    const moment = dateFormat(language, { dateStyle: "medium", timeStyle: "short" });
    const weekdayTime = dateFormat(language, {
      weekday: "long",
      hour: "2-digit",
      minute: "2-digit",
    });
    const dayTime = dateFormat(language, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    // A deadline this week reads as its weekday and time ("Friday 12:00"), a later one with its date.
    const soon = (at: number) => (at - Date.now() < WEEK_MS ? weekdayTime : dayTime).format(at);
    const mine = (actor: DecisionView["actor"] | null) =>
      actor?.kind === "person" && me !== null && actor.id === me;
    const field = (view: DecisionView) => {
      const name = view.data?.field;
      return name === "approvalMode" ? t("company.changes.fields.approvalMode") : "";
    };
    const title = (view: DecisionView): string =>
      view.kind === "rule"
        ? t(`rules.decision.title.${ruleChange(view)?.kind ?? "changed"}`, {
            title: view.title ?? "",
          })
        : view.kind === "draft"
          ? t("company.decisions.draft.title", { to: view.title ?? "" })
          : view.kind === "takeover"
            ? (view.title ?? t("steps.takeover.done"))
            : view.kind === "review"
              ? (view.title ?? t("company.decisions.review.title"))
              : (view.title ??
                (view.kind === "change"
                  ? t("company.decisions.changeTitle", { field: field(view) })
                  : t("company.decisions.detailTitle")));
    // The answers to a draft, a takeover and an owner's action are Novogent's own, so they read in
    // the person's language.
    const option = (view: DecisionView, id: string | null): string | null =>
      view.kind === "draft" && (id === "send" || id === FROM_NOW_ON || id === "cancel")
        ? t(`company.decisions.draft.${id}`)
        : view.kind === "takeover" && (id === "done" || id === "declined")
          ? t(`company.decisions.takeover.${id}`)
          : holdsAction(view) && (id === "allow" || id === FROM_NOW_ON || id === "decline")
            ? t(`company.decisions.ownerAction.${id}`)
            : view.kind === "rule" &&
                (id === "keep" ||
                  id === "undo" ||
                  id === "edit" ||
                  id === "accept" ||
                  id === "decline")
              ? t(`rules.decision.option.${id}`)
              : optionLabel(view, id);
    /** What was decided: the chosen option, or the person's own words where they picked none. */
    const chosenIn = (view: DecisionView): string | null =>
      answeredInOwnWords(view) ? view.note : option(view, view.choice);
    /** The ways of sending a held draft holds, as a person reads them. */
    const ways = (view: DecisionView): string =>
      new Intl.ListFormat(language, { type: "conjunction" }).format(
        sendWays(view).map((way) =>
          isCommandWay(way)
            ? t(`company.decisions.ways.${COMMAND_WAYS[way]}`)
            : t("company.decisions.ways.tool", {
                name: way.replace(/^(?:mcp|connectors)__|^terminal:/, "").replaceAll("__", " · "),
              }),
        ),
      );
    const person = (view: DecisionView) => view.settledBy?.name ?? view.actor.name;
    const state = (view: DecisionView): string => {
      const chosen = option(view, view.choice) ?? "";
      if (view.kind === "review") {
        if (view.status === "pending") return t("company.decisions.review.waiting");
        const name = person(view);
        return name
          ? t("company.decisions.review.reviewed", { name })
          : t("company.decisions.review.reviewedSomeone");
      }
      switch (decisionState(view)) {
        case "waiting":
          return t("company.decisions.state.waiting");
        case "answered": {
          if (sentUnder(view)) return t("company.decisions.state.sentAllowed");
          const name = person(view);
          if (answeredInOwnWords(view))
            return name
              ? t("company.decisions.state.answeredOwn", { name })
              : t("company.decisions.state.answeredOwnSomeone");
          return name
            ? t("company.decisions.state.answered", { name, option: chosen })
            : t("company.decisions.state.answeredSomeone", { option: chosen });
        }
        case "silence":
          return t("company.decisions.state.silence", { option: chosen });
        case "closed":
          return t("company.decisions.state.closed");
        case "bot":
          return t("company.decisions.state.bot", { bot: botName(view.bot) });
        case "reversal": {
          const name = person(view);
          return name
            ? t("company.decisions.state.reversal", { name })
            : t("company.decisions.state.reversalSomeone");
        }
        case "change": {
          const name = person(view);
          return name
            ? t("company.decisions.state.change", { name })
            : t("company.decisions.state.changeSomeone");
        }
      }
    };
    const when = (at: number) => words.time(at, Date.now());
    /** When a waiting decision is due, or how long it has waited when it has no deadline. */
    const due = (view: Pick<DecisionView, "deadline" | "createdAt">): string =>
      view.deadline !== null
        ? t("company.decisions.line.until", { when: soon(view.deadline) })
        : when(view.createdAt);
    /**
     * A list row's line under the title: the Bot, then when a waiting decision is due or what
     * settled it and when, in the second person where the signed-in person did it.
     */
    const line = (view: DecisionView): string => {
      // A changed rule comes from whoever asked for it, not from the Bot that wrote it down.
      const bot =
        view.kind === "rule" ? ruleAsker(view, botName) : view.bot ? botName(view.bot) : null;
      const at = view.settledAt ?? view.createdAt;
      const chosen = option(view, view.choice) ?? "";
      const parts = (...items: (string | null)[]) => items.filter(Boolean).join(" · ");
      switch (decisionState(view)) {
        case "waiting":
          return parts(bot, due(view));
        case "answered":
          return parts(
            bot,
            mine(view.settledBy) && answeredInOwnWords(view)
              ? t("company.decisions.line.youWrote")
              : view.kind !== "review" && mine(view.settledBy) && chosen
                ? t("company.decisions.line.youChose", { option: chosen })
                : state(view),
            when(at),
          );
        case "silence":
          return parts(bot, state(view));
        case "closed":
          return parts(bot, state(view), when(at));
        case "reversal":
          return parts(
            bot,
            mine(view.settledBy ?? view.actor)
              ? t("company.decisions.line.youReversed")
              : state(view),
            when(at),
          );
        case "bot":
        case "change":
          return parts(state(view), when(at));
      }
    };
    const amount = (view: Pick<DecisionView, "amount">) => decisionAmount(view, language);
    return {
      title,
      option,
      ways,
      chosen: chosenIn,
      state,
      line,
      botName,
      when,
      due,
      amount,
      /**
       * A list row's words: the amount at the end of the title, except on a Bot's own decision,
       * whose row ends in its Undo and whose line starts with the amount.
       */
      row: (view: DecisionView) => {
        const sum = amount(view);
        const own = view.kind === "decision";
        return {
          amount: own ? null : sum,
          line: own && sum ? `${sum} · ${line(view)}` : line(view),
        };
      },
      moment: (at: number) => moment.format(at),
    };
  }, [t, words, botName, language, me]);
}

/** Each Bot by its company ID, for the colour of its face. */
function useBotsById(): ReadonlyMap<string, Bot> {
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  return useMemo(() => new Map((bots.data ?? []).map((bot) => [bot.id, bot])), [bots.data]);
}

/**
 * The face a decision shows: its Bot's, or a grey disc with the scale for one no Bot raised (a
 * change of the operating policy). `waiting` adds the pulsing `warning` dot at its corner.
 */
export function DecisionFace({
  view,
  size,
  waiting = false,
}: {
  view: DecisionView;
  size: 32 | 36 | 40;
  waiting?: boolean;
}) {
  const bots = useBotsById();
  const bot = view.bot ? bots.get(view.bot) : undefined;
  return (
    <span
      className={cn(
        "relative shrink-0",
        size === 40 ? "size-10" : size === 36 ? "size-9" : "size-8",
      )}
    >
      {view.bot ? (
        <BotFace botId={view.bot} size={size} hue={bot ? hueForBot(bot) : undefined} />
      ) : (
        <span
          aria-hidden
          className="grid size-full place-items-center rounded-full bg-fill-2 text-ink-2 [&_svg]:size-1/2"
        >
          {view.kind === "takeover" ? (
            <Monitor />
          ) : view.kind === "review" ? (
            <ListChecks />
          ) : (
            <Scale />
          )}
        </span>
      )}
      {waiting ? <WaitingDot large={size === 40} /> : null}
    </span>
  );
}

/** The pulsing `warning` dot at the corner of a face that waits for the person. */
export function WaitingDot({ large = false }: { large?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute -end-px -bottom-px animate-pulse rounded-full bg-warning ring-2 ring-elevated",
        large ? "size-3" : "size-2.75",
      )}
    />
  );
}

/** Reverses a settled decision, to another option when `choice` names one, and tells its Bot. */
function useReverse(
  view: Pick<DecisionView, "id" | "bot" | "choice" | "settledBy" | "reversedBy">,
) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const botName = useBotNames();
  return useMutation({
    mutationFn: (input: { choice?: string; note?: string }) =>
      client.company.reverse({ id: view.id, ...input }),
    onSuccess: (reversed) => {
      void queryClient.invalidateQueries({ queryKey: orpc.company.decision.key() });
      refreshDecisionLists(orpc, queryClient);
      if (allowsFromNowOn(view)) {
        toast(t("company.decisions.permission.endedToast", { bot: botName(reversed.bot) }));
        return;
      }
      toast(
        t(
          reversed.delivered ? "company.decisions.reversedToast" : "company.decisions.notDelivered",
          {
            bot: botName(reversed.bot),
          },
        ),
      );
    },
    onError: () => toast.error(t("company.decisions.reverseFailed")),
  });
}

/**
 * One decision in the phone's list: its Bot's face (with the waiting dot), its title and line,
 * opening its page. A Bot's own decision is reversed from the row itself, and says so once it is.
 */
export function DecisionRow({ view }: { view: DecisionView }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const reverse = useReverse(view);
  const title = words.title(view);
  const row = words.row(view);
  const own = view.kind === "decision";
  return (
    <li className="flex min-h-17 items-center gap-3 ps-3.5 pe-2.5 not-first:separator-t [--ng-separator-end:0.875rem] [--ng-separator-start:4.125rem]">
      <Link
        id={`decision-${view.id}`}
        to="/company/decisions/$decisionId"
        params={{ decisionId: view.id }}
        className="flex min-w-0 flex-1 items-center gap-3 self-stretch rounded-xl focus-visible:-outline-offset-2"
      >
        <DecisionFace view={view} size={40} waiting={view.status === "pending"} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-baseline gap-2 font-heading text-subhead font-medium">
            <span className="min-w-0 flex-1 truncate">{title}</span>
            {row.amount ? (
              <span data-amount className="flex-none tabular-nums">
                {row.amount}
              </span>
            ) : null}
          </span>
          <span className="truncate text-footnote text-ink-2">{row.line}</span>
        </span>
      </Link>
      {own && view.reversedBy ? (
        <span className="flex h-8 shrink-0 items-center gap-1 px-1 text-caption text-ink-2">
          <Check aria-hidden className="size-3.5 text-success" strokeWidth={2.4} />
          {t("company.decisions.pill.reversed")}
        </span>
      ) : own ? (
        <Button
          size="sm"
          data-action="reverse-row"
          aria-label={t("company.decisions.undoRow", { title })}
          busy={reverse.isPending}
          onClick={() => reverse.mutate({})}
        >
          {t("company.decisions.reverseBot")}
        </Button>
      ) : (
        <ChevronRight aria-hidden className="size-4.5 shrink-0 text-ink-3" strokeWidth={2} />
      )}
    </li>
  );
}

/**
 * One decision in the wide frame's list beside the open one: a 54 px row with its face, title and
 * line, lit while its decision is open.
 */
export function DecisionPaneRow({ view }: { view: DecisionView }) {
  const words = useDecisionWords();
  const row = words.row(view);
  return (
    <li>
      <Link
        id={`decision-${view.id}`}
        to="/company/decisions/$decisionId"
        params={{ decisionId: view.id }}
        className="flex h-13.5 items-center gap-3 rounded-xl px-3 transition-colors hover:bg-fill-1 focus-visible:-outline-offset-2 data-[status=active]:bg-fill-1"
      >
        <DecisionFace view={view} size={36} waiting={view.status === "pending"} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-baseline gap-2 font-heading font-medium">
            <span className="min-w-0 flex-1 truncate text-subhead compact:text-title">
              {words.title(view)}
            </span>
            {row.amount ? (
              <span
                data-amount
                className="flex-none text-footnote tabular-nums compact:text-subhead"
              >
                {row.amount}
              </span>
            ) : null}
          </span>
          <span className="truncate text-footnote text-ink-2 compact:text-subhead">{row.line}</span>
        </span>
      </Link>
    </li>
  );
}

/** How long typing rests before the search runs. */
const SEARCH_REST_MS = 300;

type DecisionFilter = "all" | "waiting" | "decided";

/**
 * The Decisions screen's list and what narrows it: the words typed into the search, the filter,
 * and the decisions they keep, waiting ones first. `enabled` holds the reads back where no list
 * shows (a decision's own page on a phone).
 */
export function useDecisionBrowse({ enabled }: { enabled: boolean }) {
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DecisionFilter>("all");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(typed.trim()), SEARCH_REST_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  const waiting = useQuery({
    ...orpc.company.waiting.queryOptions(),
    enabled,
    meta: { ownErrorState: true },
  });
  const history = useInfiniteQuery({
    ...orpc.company.decisions.infiniteOptions({
      input: (cursor: string | undefined) => ({ status: "settled" as const, limit: 30, cursor }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.next ?? undefined,
    }),
    enabled,
    meta: { ownErrorState: true },
  });
  // The filter narrows a search on the server, so each page it reads is full of what shows.
  const foundStatus =
    filter === "waiting" ? "pending" : filter === "decided" ? "settled" : undefined;
  const found = useInfiniteQuery({
    ...orpc.company.decisions.infiniteOptions({
      input: (cursor: string | undefined) => ({ query, status: foundStatus, limit: 50, cursor }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.next ?? undefined,
    }),
    enabled: enabled && query !== "",
    meta: { ownErrorState: true },
  });

  const searching = query !== "";
  const status: "loading" | "error" | "ready" = searching
    ? found.isPending
      ? "loading"
      : found.isError
        ? "error"
        : "ready"
    : waiting.isPending || history.isPending
      ? "loading"
      : waiting.isError || history.isError
        ? "error"
        : "ready";
  const foundAll = found.data?.pages.flatMap((page) => page.decisions) ?? [];
  const waitingAll = searching
    ? foundAll.filter((view) => view.status === "pending")
    : (waiting.data?.decisions ?? []);
  const decidedAll = searching
    ? foundAll.filter((view) => view.status === "settled")
    : (history.data?.pages.flatMap((page) => page.decisions) ?? []);
  const shownWaiting = filter === "decided" ? [] : waitingAll;
  const shownDecided = filter === "waiting" ? [] : decidedAll;
  // The server counts every page, so the counts hold before the older pages are read.
  const counted = (searching ? found.data : history.data)?.pages[0]?.counts;
  const waitingCount = searching ? counted?.pending : waiting.data?.decisions.length;
  const decidedCount = counted?.settled;
  const known = (count: number | undefined) => (status === "ready" ? count : undefined);
  const paged = searching ? found : history;

  return {
    typed,
    setTyped,
    searching,
    filter,
    setFilter,
    /** On a phone, the search field under the title is open. */
    open,
    setOpen,
    status,
    retry: () => {
      if (searching) void found.refetch();
      else {
        void waiting.refetch();
        void history.refetch();
      }
    },
    waiting: shownWaiting,
    decided: shownDecided,
    counts: {
      all: known(
        waitingCount === undefined || decidedCount === undefined
          ? undefined
          : waitingCount + decidedCount,
      ),
      waiting: known(waitingCount),
      decided: known(decidedCount),
    },
    /** The decision the wide frame opens when none is named: the list's first. */
    first: shownWaiting[0] ?? shownDecided[0] ?? null,
    /** The next page of the history, or of what the search found. */
    older: {
      shown: (searching || filter !== "waiting") && paged.hasNextPage,
      busy: paged.isFetchingNextPage,
      load: () => void paged.fetchNextPage(),
    },
  };
}

type DecisionBrowse = ReturnType<typeof useDecisionBrowse>;

const Browse = createContext<DecisionBrowse | null>(null);

/** Shares the list's state from the Decisions layout with the pages under it. */
export const DecisionBrowseProvider = Browse.Provider;

export function useBrowse(): DecisionBrowse {
  const browse = useContext(Browse);
  if (!browse) throw new Error("useBrowse needs the Decisions layout around it.");
  return browse;
}

/** All, Waiting (with the `warning` dot) and Decided over the list, each with its count. */
export function DecisionFilters() {
  const { t } = useTranslation();
  const browse = useBrowse();
  return (
    <FilterPills
      label={t("company.decisions.filter.label")}
      value={browse.filter}
      onChange={browse.setFilter}
      options={[
        { value: "all", label: t("company.decisions.filter.all"), count: browse.counts.all },
        {
          value: "waiting",
          label: t("company.decisions.filter.waiting"),
          count: browse.counts.waiting,
          dot: "warning",
        },
        {
          value: "decided",
          label: t("company.decisions.filter.decided"),
          count: browse.counts.decided,
        },
      ]}
    />
  );
}

/**
 * The precedent search: words every decision it keeps holds in its title, detail or note, as Bots
 * look for an earlier case before they bring one, with that hint under it.
 */
export function DecisionSearch({
  autoFocus = false,
  className,
}: {
  autoFocus?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const browse = useBrowse();
  const hintId = useId();
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <SearchField
        name="decision-search"
        label={t("company.decisions.search")}
        value={browse.typed}
        onChange={browse.setTyped}
        describedBy={hintId}
        autoFocus={autoFocus}
      />
      <p id={hintId} className="px-3.5 text-caption text-pretty text-ink-3 compact:text-footnote">
        {t("company.decisions.searchHint")}
      </p>
    </div>
  );
}

/** The ink plate at the head of an open decision or a review, in the dark palette's words. */
export const PLATE = "scheme-dark bg-plate text-ink";

/** The card an open item stands in beside its list: a decision, a Bot's ask, a request. */
export const DETAIL_CARD = "card flex min-w-0 flex-col gap-4.5 p-2 pb-5";

/** A heading inside an open item, 16 px under a finger and 15 px for a mouse. */
export const DETAIL_HEADING = "font-heading text-body font-medium compact:text-title";

/** A decision read by its id, shown from the list's copy of it while the read runs. */
export function useDecision(decisionId: string, initial?: DecisionView) {
  return useQuery({
    ...orpc.company.decision.queryOptions({ input: { id: decisionId } }),
    ...(initial ? { placeholderData: initial } : {}),
    meta: { ownErrorState: true },
    retry: (count, error) =>
      !(error instanceof ORPCError && error.code === "NOT_FOUND") && count < 3,
  });
}

/** A decision's read while it loads, is gone or fails; `children` draws it once it is here. */
export function DecisionLoaded({
  decision,
  children,
}: {
  decision: ReturnType<typeof useDecision>;
  children: (view: DecisionView) => ReactNode;
}) {
  const { t } = useTranslation();
  if (decision.data) return children(decision.data);
  if (decision.isPending) return <ListSkeleton label={t("common.loading")} rows={3} />;
  if (decision.error instanceof ORPCError && decision.error.code === "NOT_FOUND")
    return <EmptyState role="alert">{t("company.decisions.notFound")}</EmptyState>;
  return (
    <LoadError
      message={t("company.decisions.loadError")}
      retry={t("common.retry")}
      onRetry={() => void decision.refetch()}
    />
  );
}

/**
 * One open decision: the plate with its Bot and title, why it came, the answer while it waits or
 * the outcome once settled, its facts, and the reversal. A takeover or a review is its own card,
 * with the outcome under it once settled. `titled` leaves the title to the page on a phone.
 */
export function DecisionDetail({ view, titled = true }: { view: DecisionView; titled?: boolean }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const titleId = useId();
  const reasonId = useId();
  const bot =
    view.kind === "rule"
      ? (ruleAsker(view, words.botName) ?? t("company.changes.someone"))
      : view.bot
        ? words.botName(view.bot)
        : "";
  const waiting = decisionState(view) === "waiting";
  const title = words.title(view);

  if (view.kind === "takeover" || view.kind === "review")
    return (
      <div className="flex min-w-0 flex-col gap-4">
        {view.kind === "takeover" ? (
          <TakeoverCard decisionId={view.id} title={view.title} initial={view} />
        ) : (
          <ReviewCard decisionId={view.id} title={view.title} initial={view} />
        )}
        {waiting ? null : (
          <article aria-label={title} className="card flex flex-col gap-4.5 p-2 pt-4 pb-5">
            <Outcome view={view} bot={bot} />
            <Facts view={view} />
          </article>
        )}
      </div>
    );

  const reason =
    view.kind === "reversal" ? (answeredInOwnWords(view) ? null : view.note) : view.detail;
  return (
    <article
      {...(titled ? { "aria-labelledby": titleId } : { "aria-label": title })}
      className={DETAIL_CARD}
    >
      <Plate view={view} title={titled ? <PlateTitle id={titleId}>{title}</PlateTitle> : null} />
      <RuleChangeText view={view} className="mx-3" />
      {reason ? (
        <section aria-labelledby={reasonId} className="px-3">
          <h3 id={reasonId} className={DETAIL_HEADING}>
            {view.kind === "reversal"
              ? t("company.decisions.whyReversed")
              : t("company.decisions.why")}
          </h3>
          {/* Bots write their reasons in Markdown, as they write in chat. */}
          <div className="mt-1.5 max-w-155 text-subhead font-normal text-pretty break-words compact:text-title">
            <Markdown text={reason} />
          </div>
        </section>
      ) : null}
      {/* What waiting costs and the work it holds up are read before the answer, not after it. */}
      {waiting ? null : <Outcome view={view} bot={bot} />}
      <Facts view={view} />
      {waiting ? <Answer view={view} bot={bot} /> : null}
      {!waiting &&
      ((view.kind === "escalation" && !holdsAction(view)) ||
        allowsFromNowOn(view) ||
        (view.kind === "decision" && !view.reversedBy)) ? (
        <Reverse view={view} bot={bot} />
      ) : null}
      {view.reverses ? (
        <Link
          to="/company/decisions/$decisionId"
          params={{ decisionId: view.reverses }}
          className="pressable mx-3 inline-flex h-10 items-center gap-1.5 self-start rounded-full bg-fill-1 px-4 text-subhead font-medium hover:bg-fill-2 compact:text-body pointer-coarse:h-11 [&_svg]:size-4"
        >
          {t("company.decisions.seeOriginal")}
          <ArrowRight aria-hidden />
        </Link>
      ) : null}
    </article>
  );
}

/**
 * The plate: the Bot's face, who brought or made the decision and when, where it stands, the way
 * to the Bot's chat, then the title.
 */
function Plate({ view, title }: { view: DecisionView; title: ReactNode }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const bot = view.bot ? words.botName(view.bot) : null;
  const section = useBotSection(view.bot);
  const state = decisionState(view);
  const asker = ruleAsker(view, words.botName);
  const by = asker
    ? t(ruleChange(view)?.proposed ? "rules.decision.proposedBy" : "rules.decision.by", {
        name: asker,
      })
    : view.kind === "reversal" && bot
      ? t("company.decisions.reversalOf", { bot })
      : view.kind === "escalation" || view.kind === "draft"
        ? bot
          ? t("company.decisions.from", { bot })
          : words.state(view)
        : words.state(view);
  const pill =
    state === "waiting"
      ? t("company.decisions.state.waiting")
      : view.reversedBy || state === "reversal"
        ? t("company.decisions.pill.reversed")
        : state === "bot"
          ? t("company.decisions.pill.own")
          : state === "silence"
            ? t("company.decisions.pill.silence")
            : state === "closed"
              ? t("company.decisions.pill.closed")
              : t("company.decisions.pill.settled");
  return (
    <DetailPlate
      face={<DecisionFace view={view} size={32} />}
      by={<span className="break-words whitespace-normal">{by}</span>}
      meta={[section, words.when(view.createdAt)].filter(Boolean).join(" · ")}
      pill={pill}
      waiting={state === "waiting"}
      // A rule was asked for in its asker's own chat, which the person here cannot open.
      chat={view.kind === "rule" ? null : view.bot}
      topic={view.topic}
    >
      {title}
      <DecisionSum view={view} />
    </DetailPlate>
  );
}

/** Open the conversation in which the Bot raised the decision. */
export function DecisionChat({
  bot,
  topic,
  children,
  className,
}: {
  bot: string;
  topic?: string | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      to="/bots/$botId"
      params={{ botId: bot }}
      search={topic ? { topic } : {}}
      className={className ?? "break-words whitespace-normal hover:underline"}
    >
      {children}
    </Link>
  );
}

/**
 * The ink plate at the head of an open item, a decision, a Bot's ask or a request: its face, who
 * brought it, where it sits and when, the pill saying where it stands (lime while it waits), the
 * way to the Bot's chat, and under them its title.
 */
export function DetailPlate({
  face,
  by,
  meta,
  pill,
  waiting,
  chat,
  topic,
  children,
}: {
  face: ReactNode;
  by: ReactNode;
  meta: string;
  pill: string;
  waiting: boolean;
  /** The Bot whose chat the plate opens; none for an item no Bot brought. */
  chat: string | null;
  topic?: string | null;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className={cn(PLATE, "rounded-2xl pt-4 ps-4.5 pe-4 pb-4.5")}>
      <div className="flex items-center gap-2.5">
        {face}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-subhead font-medium compact:text-body">{by}</span>
          <span className="truncate text-caption text-ink-2 compact:text-footnote">{meta}</span>
        </span>
        <span
          className={cn(
            "inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-caption font-medium compact:text-footnote",
            waiting ? "bg-highlight/16 text-highlight" : "bg-fill-3",
          )}
        >
          {pill}
        </span>
        {chat ? (
          <DecisionChat
            bot={chat}
            topic={topic}
            className="pressable inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full bg-fill-3 px-3 text-footnote font-medium hover:bg-fill-2 max-sm:w-11 max-sm:px-0 compact:text-subhead pointer-coarse:h-11 [&_svg]:size-4"
          >
            <MessageSquare aria-hidden />
            <span className="max-sm:sr-only">{t("company.decisions.openChat")}</span>
          </DecisionChat>
        ) : null}
      </div>
      {children}
    </div>
  );
}

/** An open item's title on its plate, where the page above does not already carry it. */
export function PlateTitle({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mt-3.5 font-heading text-headline text-balance break-words">
      {children}
    </h2>
  );
}

/**
 * The money a decision spends or commits on its ink plate, in Roundo's figure size, with the few
 * words its Bot gave on what it covers; nothing when it named no money.
 */
export function DecisionSum({ view, className }: { view: DecisionView; className?: string }) {
  const words = useDecisionWords();
  const sum = words.amount(view);
  if (!sum) return null;
  return (
    <p data-amount className={cn("mt-1 flex flex-wrap items-baseline gap-x-2.5", className)}>
      <span className="font-heading text-figure tabular-nums">{sum}</span>
      {view.amount?.note ? (
        <span className="text-footnote text-ink-2">{view.amount.note}</span>
      ) : null}
    </p>
  );
}

/** A button whose words a Bot wrote: as tall as they need. */
const WRAPPING_BUTTON =
  "h-auto min-h-10 py-2 whitespace-normal pointer-coarse:h-auto pointer-coarse:min-h-11";

/**
 * The answers the person may give: letting a Bot send on its own from now on reaches everybody's
 * turns with it, so only whoever manages the Bot is offered it.
 */
function useOffered(view: Pick<DecisionView, "kind" | "bot" | "options"> | undefined) {
  const { may } = useBotRights(view?.bot ?? "");
  const options = view?.options ?? [];
  return view?.kind === "draft" && !may("manage")
    ? options.filter((option) => option.id !== FROM_NOW_ON)
    : options;
}

/** Whether only an owner of the installation may answer the decision and the person here is none. */
function useOwnersOnly(view: DecisionView | undefined): boolean {
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  return view?.data?.forOwner === true && access.data?.superadmin !== true;
}

function OwnersOnlyNote() {
  const { t } = useTranslation();
  return (
    <p className="text-footnote text-pretty text-ink-2" data-note="for-owner">
      {t("company.decisions.forOwner")}
    </p>
  );
}

/** Opens the field for an answer in the person's own words, beside a decision's options. */
function WriteAnswer({
  disabled,
  returned,
  onOpen,
}: {
  disabled: boolean;
  /** The field was just closed, so the focus comes back here. */
  returned: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Button
      name="write-answer"
      autoFocus={returned}
      disabled={disabled}
      icon={<PencilLine aria-hidden />}
      onClick={onOpen}
    >
      {t("company.decisions.own.write")}
    </Button>
  );
}

/**
 * An answer in the person's own words, in place of the options: the words are the answer, so no
 * option can be sent with them by mistake.
 */
function OwnAnswer({
  bot,
  busy,
  onSend,
  onCancel,
}: {
  bot: string;
  busy: boolean;
  onSend: (words: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [words, setWords] = useState("");
  const ready = words.trim().length > 0;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !busy) onSend(words.trim());
      }}
    >
      <Field
        label={t("company.decisions.own.label")}
        hint={t("company.decisions.own.hint", { bot })}
      >
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            aria-describedby={describedBy}
            name="own-answer"
            autoFocus
            rows={3}
            maxLength={1000}
            value={words}
            onChange={(event) => setWords(event.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button disabled={busy} onClick={onCancel}>
          {t("company.decisions.own.back")}
        </Button>
        <Button variant="primary" type="submit" name="send-answer" busy={busy} disabled={!ready}>
          {t("company.decisions.own.send")}
        </Button>
      </div>
    </form>
  );
}

/**
 * The answer while a decision waits: its options, the recommended one in the ink. An escalation
 * also takes the person's own words; the other kinds take a note that goes with the option.
 */
function Answer({ view, bot }: { view: DecisionView; bot: string }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const answer = useAnswer(view);
  const [note, setNote] = useState("");
  const [writing, setWriting] = useState<boolean | null>(null);
  const headId = useId();
  const ownersOnly = useOwnersOnly(view);
  const options = useOffered(view);
  if (writing)
    return (
      <section aria-labelledby={headId} className="flex flex-col gap-2 px-3">
        <h3 id={headId} className={cn(DETAIL_HEADING, "mb-0.5")}>
          {t("company.decisions.answer")}
        </h3>
        <OwnAnswer
          bot={bot}
          busy={answer.isPending}
          onSend={(words) => answer.mutate({ choice: OWN_ANSWER, note: words })}
          onCancel={() => setWriting(false)}
        />
        <AnswerHint view={view} bot={bot} />
      </section>
    );
  return (
    <section aria-labelledby={headId} className="flex flex-col gap-2 px-3">
      <h3 id={headId} className={cn(DETAIL_HEADING, "mb-0.5")}>
        {t("company.decisions.answer")}
      </h3>
      {view.kind === "escalation" || ownersOnly ? null : (
        <Field
          label={t("company.decisions.note", { bot })}
          hint={t("company.decisions.noteHint")}
          className="mb-1.5"
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              name="decision-note"
              value={note}
              maxLength={1000}
              autoComplete="off"
              onChange={(event) => setNote(event.target.value)}
            />
          )}
        </Field>
      )}
      <div role="group" aria-labelledby={headId} className="flex flex-col gap-2">
        {options.map((option) => {
          const recommended = option.id === view.recommendation;
          return (
            <button
              key={option.id}
              id={`option-${option.id}`}
              type="button"
              disabled={answer.isPending || ownersOnly}
              aria-describedby={option.id === FROM_NOW_ON ? "from-now-on" : undefined}
              onClick={() =>
                answer.mutate({
                  choice: option.id,
                  ...(note.trim() ? { note } : {}),
                  // `DecisionDetail` prints the call or the message above these buttons.
                  ...(option.id === FROM_NOW_ON || (holdsAction(view) && option.id === "allow")
                    ? { callShown: true as const }
                    : {}),
                })
              }
              className={cn(
                "pressable flex min-h-12 items-center gap-2.5 rounded-full py-1.5 ps-4.5 pe-1.5 text-start disabled:opacity-50",
                recommended
                  ? "bg-accent text-accent-ink hover:bg-accent-hover"
                  : "bg-fill-1 text-ink hover:bg-fill-2",
              )}
            >
              <span className="min-w-0 flex-1 text-subhead font-medium break-words compact:text-title">
                {words.option(view, option.id) ?? option.label}
              </span>
              {recommended ? (
                <span className="shrink-0 text-footnote opacity-72 compact:text-subhead">
                  {t("company.decisions.recommended")}
                </span>
              ) : null}
              <span
                aria-hidden
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-4.5 [&_svg]:stroke-2",
                  recommended ? "bg-highlight text-highlight-ink" : "bg-elevated text-ink",
                )}
              >
                <ArrowUpRight />
              </span>
            </button>
          );
        })}
      </div>
      {!ownersOnly && options.some((option) => option.id === FROM_NOW_ON) ? (
        <p
          id="from-now-on"
          className="mx-1.5 text-caption text-pretty break-words text-ink-2 compact:text-footnote"
        >
          {holdsAction(view)
            ? t("company.decisions.ownerAction.alwaysHint", { bot, action: actionName(view) })
            : t("company.decisions.draft.alwaysHint", { bot, ways: words.ways(view) })}
        </p>
      ) : null}
      {ownersOnly ? (
        <OwnersOnlyNote />
      ) : view.kind === "escalation" ? (
        <div>
          <WriteAnswer
            disabled={answer.isPending}
            returned={writing === false}
            onOpen={() => setWriting(true)}
          />
        </div>
      ) : null}
      <AnswerHint view={view} bot={bot} />
    </section>
  );
}

/** What follows from the answer, or from none by the deadline. */
function AnswerHint({ view, bot }: { view: DecisionView; bot: string }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  return (
    <p className="mx-1.5 text-caption text-pretty text-ink-2 compact:text-footnote">
      {view.deadline !== null
        ? t("company.decisions.deadline", {
            when: words.moment(view.deadline),
            option: words.option(view, view.silenceDefault) ?? "",
          })
        : view.kind === "rule"
          ? t(ruleChange(view)?.proposed ? "rules.decision.proposedHint" : "rules.decision.hint", {
              name: bot,
            })
          : t("company.decisions.answerHint", { bot })}
    </p>
  );
}

/** What was decided, by whom and when, and whether the Bot has heard it. */
function Outcome({ view, bot }: { view: DecisionView; bot: string }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const headId = useId();
  const option = words.chosen(view);
  const at = view.settledAt ?? view.createdAt;
  const closed = decisionState(view) === "closed";
  const under = sentUnder(view);
  const by = closed
    ? t(view.kind === "rule" ? "rules.decision.replaced" : "company.decisions.decidedByCard", {
        when: words.moment(at),
      })
    : view.settledBy?.kind === "system"
      ? t("company.decisions.decidedBySilence", { when: words.moment(at) })
      : view.settledBy?.kind === "bot"
        ? t("company.decisions.decidedByBot", { bot, when: words.moment(at) })
        : t("company.decisions.decidedBy", {
            name: view.settledBy?.name ?? view.actor.name ?? "",
            when: words.moment(at),
          });
  const delivers =
    view.kind === "escalation" ||
    view.kind === "draft" ||
    view.kind === "reversal" ||
    view.kind === "takeover" ||
    view.kind === "review";
  return (
    <section aria-labelledby={headId} className="flex flex-col gap-2.5 px-3">
      <h3 id={headId} className={DETAIL_HEADING}>
        {t("company.decisions.outcome")}
      </h3>
      <div
        id="decision-outcome"
        className="flex items-center gap-3 rounded-2xl bg-fill-1 py-3 ps-3.5 pe-3"
      >
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-ink [&_svg]:size-4.5"
        >
          <Check strokeWidth={2.4} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className={cn(
              "break-words",
              answeredInOwnWords(view)
                ? "text-subhead whitespace-pre-line select-text compact:text-title compact:font-normal"
                : "font-heading text-body font-medium compact:text-title",
            )}
          >
            {under ? words.state(view) : (option ?? words.state(view))}
          </span>
          <span className="text-footnote text-ink-2 compact:text-subhead">{by}</span>
        </span>
        {under ? (
          <Link
            to="/company/decisions/$decisionId"
            params={{ decisionId: under }}
            className="shrink-0 text-footnote font-medium underline-offset-2 hover:underline compact:text-subhead"
          >
            {t("company.decisions.permission.see")}
          </Link>
        ) : null}
      </div>
      {delivers && !closed && view.status === "settled" && bot ? (
        <p
          id="decision-delivery"
          className="flex items-center gap-2 px-1 text-footnote compact:text-subhead"
        >
          <span
            aria-hidden
            className={cn(
              "size-2 shrink-0 rounded-full",
              view.delivered ? "bg-success" : "bg-warning",
            )}
          />
          {view.delivered
            ? t("company.decisions.delivered", { bot })
            : t("company.decisions.notDelivered", { bot })}
        </p>
      ) : null}
      {view.reversedBy ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl bg-fill-1 py-3 ps-3.5 pe-3"
        >
          <Check aria-hidden className="size-4.5 shrink-0 text-success" strokeWidth={2.4} />
          <span className="min-w-0 flex-1 text-footnote compact:text-subhead">
            {t("company.decisions.reversedLater")}
          </span>
          <Link
            to="/company/decisions/$decisionId"
            params={{ decisionId: view.reversedBy }}
            className="shrink-0 text-footnote font-medium underline-offset-2 hover:underline compact:text-subhead"
          >
            {t("company.decisions.seeReversal")}
          </Link>
        </div>
      ) : null}
    </section>
  );
}

/** The facts under the outcome: what waiting costs, the work it belongs to and the person's note. */
function Facts({ view }: { view: DecisionView }) {
  const { t } = useTranslation();
  const facts = [
    view.costOfWaiting
      ? { key: "cost", label: t("company.decisions.costOfWaiting"), text: view.costOfWaiting }
      : null,
    view.cardId
      ? {
          key: "card",
          label: t("company.decisions.linkedWork"),
          text: view.work
            ? [
                view.work.title,
                view.work.goal ? t("company.decisions.forGoal", { goal: view.work.goal }) : null,
              ]
                .filter(Boolean)
                .join("\n")
            : t("company.decisions.card", { id: view.cardId }),
        }
      : null,
    view.note && view.kind !== "reversal" && !answeredInOwnWords(view)
      ? { key: "note", label: t("company.decisions.noteFact"), text: view.note }
      : null,
  ].filter((fact) => fact !== null);
  if (facts.length === 0) return null;
  return (
    <dl className="mx-3 rounded-2xl bg-fill-1 px-4 py-0.5">
      {facts.map((fact) => (
        <div key={fact.key} className="py-2.5 not-first:border-t not-first:border-line">
          <dt className="text-caption text-ink-3 compact:text-footnote">{fact.label}</dt>
          <dd className="mt-0.5 text-footnote whitespace-pre-line text-pretty break-words select-text compact:text-subhead">
            {fact.text}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Reversing a settled decision: an answered escalation changes to any other option or to the
 * person's own words, a Bot's own decision is reversed once, and what a Bot was allowed from now on
 * ends. The Bot hears of it either way.
 */
function Reverse({ view, bot }: { view: DecisionView; bot: string }) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const lasting = allowsFromNowOn(view);
  const [why, setWhy] = useState("");
  const [writing, setWriting] = useState<boolean | null>(null);
  const headId = useId();
  const reverse = useReverse(view);
  const standing = useQuery({
    ...orpc.company.decision.queryOptions({ input: { id: view.reversedBy ?? view.id } }),
    enabled: view.reversedBy !== null,
    meta: { ownErrorState: true },
  });
  const ownersOnly = useOwnersOnly(view);
  const current = view.reversedBy ? (standing.data?.choice ?? null) : view.choice;
  const run = (choice?: string) =>
    reverse.mutate(
      { ...(choice ? { choice } : {}), ...(why.trim() ? { note: why } : {}) },
      { onSuccess: () => setWhy("") },
    );
  if (ownersOnly) return null;
  return (
    <section id="decision-reverse" aria-labelledby={headId} className="flex flex-col gap-2.5 px-3">
      <div>
        <h3 id={headId} className={DETAIL_HEADING}>
          {lasting ? t("company.decisions.permission.title") : t("company.decisions.reverse")}
        </h3>
        <p className="mt-0.5 text-footnote text-pretty break-words text-ink-2 compact:text-subhead">
          {!lasting
            ? t("company.decisions.reverseHint", { bot })
            : holdsAction(view)
              ? t("company.decisions.permission.actionHint", { bot, action: actionName(view) })
              : t("company.decisions.permission.sendHint", { bot, ways: words.ways(view) })}
        </p>
      </div>
      {writing ? (
        <OwnAnswer
          bot={bot}
          busy={reverse.isPending}
          onSend={(words) =>
            reverse.mutate(
              { choice: OWN_ANSWER, note: words },
              { onSuccess: () => setWriting(null) },
            )
          }
          onCancel={() => setWriting(false)}
        />
      ) : (
        <>
          <Field label={t("company.decisions.reverseWhy")}>
            {({ id }) => (
              <Input
                id={id}
                name="reverse-why"
                value={why}
                maxLength={1000}
                autoComplete="off"
                onChange={(event) => setWhy(event.target.value)}
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-2">
            {view.kind === "escalation" && !lasting ? (
              <>
                {reversalOptions(view, current).map((option) => (
                  // A Bot writes the options, so a long one wraps instead of running out of the card.
                  <Button
                    key={option.id}
                    id={`reverse-${option.id}`}
                    icon={<Undo2 aria-hidden />}
                    disabled={reverse.isPending}
                    onClick={() => run(option.id)}
                    className={WRAPPING_BUTTON}
                  >
                    {t("company.decisions.reverseTo", { option: option.label })}
                  </Button>
                ))}
                <WriteAnswer
                  disabled={reverse.isPending}
                  returned={writing === false}
                  onOpen={() => setWriting(true)}
                />
              </>
            ) : (
              <Button icon={<Undo2 aria-hidden />} busy={reverse.isPending} onClick={() => run()}>
                {lasting
                  ? t("company.decisions.permission.end")
                  : t("company.decisions.reverseBot")}
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

/** Answers an escalation as the signed-in person; a stale answer reads the decision again. */
export function useAnswer(view: Pick<DecisionView, "id" | "bot">) {
  const { t } = useTranslation();
  const ruleError = useRuleError();
  const queryClient = useQueryClient();
  const botName = useBotNames();
  return useMutation({
    mutationFn: (input: { choice: string; note?: string; callShown?: true }) =>
      client.company.answer({ id: view.id, ...input }),
    onSuccess: (answered) => {
      queryClient.setQueryData(
        orpc.company.decision.queryKey({ input: { id: view.id } }),
        answered,
      );
      refreshDecisionLists(orpc, queryClient);
      if (answered.kind === "rule") {
        void queryClient.invalidateQueries({ queryKey: orpc.rules.key() });
        toast(
          answered.choice === "decline"
            ? t("rules.decision.declined", { name: botName(answered.bot) })
            : t(
                answered.choice === "accept"
                  ? "rules.decision.accepted"
                  : answered.choice === "undo"
                    ? "rules.decision.undone"
                    : "rules.decision.kept",
              ),
        );
        return;
      }
      toast(
        t(
          answered.delivered ? "company.decisions.answeredToast" : "company.decisions.notDelivered",
          {
            bot: botName(answered.bot),
          },
        ),
      );
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: orpc.company.decision.key() });
      const code = error instanceof ORPCError ? error.code : null;
      toast.error(
        code === "ALREADY_SETTLED"
          ? t("company.decisions.alreadySettled")
          : code === "RULES_FULL"
            ? ruleError(error)
            : t("company.decisions.answerFailed"),
      );
    },
  });
}

/**
 * The head of a decision card: its icon, title, state (and its Bot when `named`, outside the
 * Bot's own chat) and the link to the decision's page.
 */
function DecisionCardHead({
  Icon,
  heading,
  view,
  named,
  decisionId,
}: {
  Icon: LucideIcon;
  heading: string;
  view: DecisionView | undefined;
  named: boolean;
  decisionId: string;
}) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const sum = view ? words.amount(view) : null;
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-8 flex-none place-items-center rounded-md bg-accent-soft text-accent">
        <Icon aria-hidden className="size-4" strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2 text-subhead font-medium">
          <span className="min-w-0 flex-1 text-pretty break-words">{heading}</span>
          {sum ? (
            <span data-amount className="flex-none font-heading tabular-nums">
              {sum}
            </span>
          ) : null}
        </p>
        <p className="text-footnote text-ink-2">
          {view
            ? [named && view.bot ? words.botName(view.bot) : null, words.state(view)]
                .filter(Boolean)
                .join(" · ")
            : t("common.loading")}
        </p>
      </div>
      <Link
        to="/company/decisions/$decisionId"
        params={{ decisionId }}
        className={buttonVariants({ variant: "accent" })}
      >
        {t("company.decisions.open")}
        <ChevronRight aria-hidden />
      </Link>
    </div>
  );
}

/**
 * An escalation or a held draft where the Bot raised it, in its chat or in the Hub: waiting, with
 * its options to answer in place (an escalation in the person's own words too), or answered, with what was chosen and by whom. Outside the chat
 * (`initial` given, from a list already read) it also names its Bot.
 */
export function EscalationCard({
  decisionId,
  title,
  initial,
}: {
  decisionId: string;
  title: string | null;
  initial?: DecisionView;
}) {
  const { t } = useTranslation();
  const words = useDecisionWords();
  const decision = useQuery({
    ...orpc.company.decision.queryOptions({ input: { id: decisionId } }),
    ...(initial ? { initialData: initial, staleTime: 30_000 } : {}),
    meta: { ownErrorState: true },
  });
  const view = decision.data;
  const answer = useAnswer({ id: decisionId, bot: view?.bot ?? null });
  const waiting = view?.status === "pending";
  const [writing, setWriting] = useState<boolean | null>(null);
  // A request for the owner shows its options to everyone, and only the owner can pick one.
  const ownersOnly = useOwnersOnly(view);
  const offered = useOffered(view);
  const heading = view ? words.title(view) : (title ?? t("company.decisions.detailTitle"));

  return (
    <section
      data-event={view?.kind === "draft" ? "draft" : "escalation"}
      data-decision={decisionId}
      data-state={view ? decisionState(view) : "loading"}
      aria-label={heading}
      className="max-w-full card p-3"
    >
      <DecisionCardHead
        Icon={Scale}
        heading={heading}
        view={view}
        named={initial !== undefined}
        decisionId={decisionId}
      />
      {view ? <RuleChangeText view={view} className="mt-3" /> : null}
      {view?.kind === "draft" && view.detail ? (
        <blockquote className="mt-3 rounded-lg bg-fill-2 px-3 py-2 text-subhead text-pretty break-words whitespace-pre-wrap select-text">
          {view.detail}
        </blockquote>
      ) : null}
      {view && waiting ? (
        <div className="mt-3 space-y-2">
          {writing ? (
            <OwnAnswer
              bot={words.botName(view.bot)}
              busy={answer.isPending}
              onSend={(said) => answer.mutate({ choice: OWN_ANSWER, note: said })}
              onCancel={() => setWriting(false)}
            />
          ) : holdsAction(view) ? null : (
            <div
              role="group"
              aria-label={t("company.decisions.answer")}
              className="flex flex-wrap gap-2"
            >
              {/* What lasts is allowed on the decision's page, where its reach is spelled out. */}
              {view.options
                .filter((option) => option.id !== FROM_NOW_ON)
                .map((option) => (
                  <Button
                    key={option.id}
                    variant={option.id === view.recommendation ? "primary" : "secondary"}
                    name="answer"
                    value={option.id}
                    disabled={answer.isPending || ownersOnly}
                    onClick={() => answer.mutate({ choice: option.id })}
                    className={WRAPPING_BUTTON}
                  >
                    {words.option(view, option.id) ?? option.label}
                    {option.id === view.recommendation ? (
                      <span className="sr-only">, {t("company.decisions.recommended")}</span>
                    ) : null}
                  </Button>
                ))}
              {view.kind === "escalation" && !ownersOnly ? (
                <WriteAnswer
                  disabled={answer.isPending}
                  returned={writing === false}
                  onOpen={() => setWriting(true)}
                />
              ) : null}
            </div>
          )}
          {ownersOnly ? (
            <OwnersOnlyNote />
          ) : holdsAction(view) ? (
            <p className="text-footnote text-pretty text-ink-2" data-note="owner-action">
              {t("company.decisions.ownerAction.open")}
            </p>
          ) : offered.some((option) => option.id === FROM_NOW_ON) ? (
            <p className="text-footnote text-pretty text-ink-2" data-note="from-now-on">
              {t("company.decisions.draft.alwaysOnPage", { bot: words.botName(view.bot) })}
            </p>
          ) : null}
          {view.deadline !== null ? (
            <p className="text-footnote text-pretty text-ink-2">
              {t("company.decisions.deadline", {
                when: words.moment(view.deadline),
                option: words.option(view, view.silenceDefault) ?? "",
              })}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** The line a delivered decision leaves in the chat, above the Bot's reply to it. */
export function DecisionMadeLine({ decisionId }: { decisionId: string }) {
  const { t } = useTranslation();
  const decision = useQuery({
    ...orpc.company.decision.queryOptions({ input: { id: decisionId } }),
    meta: { ownErrorState: true },
  });
  const view = decision.data;
  const words = useDecisionWords();
  const option = view ? words.chosen(view) : null;
  const verdicts = (verdict: string) =>
    String(view?.review?.filter((item) => item.verdict === verdict).length ?? 0);
  const text = !view
    ? t("company.decisions.madeLineGeneric")
    : view.kind === "review"
      ? t("company.decisions.review.madeLine", {
          approved: verdicts("approve"),
          changed: verdicts("change"),
          skipped: verdicts("skip"),
        })
      : view.kind === "takeover"
        ? view.choice === "declined"
          ? t("company.decisions.takeover.madeDeclined")
          : t("company.decisions.takeover.madeDone")
        : view.kind === "reversal"
          ? option
            ? t("company.decisions.madeLineChanged", { option })
            : t("company.decisions.madeLineReversed")
          : view.settledBy?.kind === "system" && option
            ? t("company.decisions.madeLineSilence", { option })
            : option
              ? t("company.decisions.madeLine", { option })
              : decisionState(view) === "closed"
                ? t("company.decisions.state.closed")
                : t("company.decisions.madeLineGeneric");
  return (
    <Link
      to="/company/decisions/$decisionId"
      params={{ decisionId }}
      data-wake="decision"
      className="pressable mx-auto flex min-h-11 max-w-full items-center justify-center gap-2 rounded-full px-3 text-footnote text-ink-2"
    >
      {view?.kind === "takeover" ? (
        <Monitor aria-hidden className="size-3.5 flex-none" />
      ) : view?.kind === "review" ? (
        <ListChecks aria-hidden className="size-3.5 flex-none" />
      ) : (
        <Scale aria-hidden className="size-3.5 flex-none" />
      )}
      <span className="min-w-0 truncate">{text}</span>
    </Link>
  );
}
