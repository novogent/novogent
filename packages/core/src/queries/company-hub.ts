import type { DecisionView } from "@novogent/api/schemas/company";
import type { WorkingCard } from "@novogent/api/schemas/hub";
import type { ReportSummary } from "@novogent/api/schemas/reports";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import {
  cardStanding,
  dateFormat,
  decisionStanding,
  requestStanding,
  type AccessRequestsState,
  type RosterRow,
} from "../index.ts";
import { useApi } from "./api.ts";
import { usePendingDecisions } from "./company.ts";
import type { NameOfBot } from "./decisions.ts";
import type { useHubBoard } from "./hub-board.ts";
import { usePutOffs } from "./put-off.ts";

type HubBoard = ReturnType<typeof useHubBoard>;

const AT_WORK: ReadonlySet<RosterRow["face"]> = new Set(["thinking", "working"]);

/** Whether the Bot works in a chat now, so its row says what it does there. */
export const atWork = (row: Pick<RosterRow, "face">): boolean => AT_WORK.has(row.face);

/** The board's cards each Bot works on now, by Bot. */
export function workingCards(board: HubBoard): Map<string, WorkingCard[]> {
  const cards = new Map<string, WorkingCard[]>();
  for (const card of board.data?.working ?? [])
    if (card.botId) cards.set(card.botId, [...(cards.get(card.botId) ?? []), card]);
  return cards;
}

/** The Bots at work now: those thinking or working in a chat, and those with a board card in hand. */
export function botsAtWork(board: HubBoard, rows: readonly RosterRow[]): RosterRow[] {
  const cards = workingCards(board);
  return rows.filter((row) => atWork(row) || cards.has(row.id));
}

/** The Bots waiting for a person: their ask, a decision they brought or a card they blocked. */
export function useWaitingBots(board: HubBoard, rows: readonly RosterRow[]): ReadonlySet<string> {
  const pending = usePendingDecisions();
  return new Set([
    ...rows.filter((row) => row.face === "waiting").map((row) => row.id),
    ...(pending.data?.decisions ?? []).flatMap((view) => (view.bot ? [view.bot] : [])),
    ...(board.data?.blocked ?? []).flatMap((card) => (card.botId ? [card.botId] : [])),
  ]);
}

export type HubTally = "working" | "waiting" | "idle" | "offline";

/**
 * Where each Bot stands: at work, waiting for a person (its ask, a decision it brought or a card it
 * blocked), unreachable, or idle; each Bot counts once, in that order.
 */
export function useHubTally(
  board: HubBoard,
  rows: readonly RosterRow[],
): { kind: HubTally; count: number }[] {
  const working = new Set(botsAtWork(board, rows).map((row) => row.id));
  const waits = useWaitingBots(board, rows);
  const count = { working: 0, waiting: 0, idle: 0, offline: 0 } satisfies Record<HubTally, number>;
  for (const row of rows) {
    if (working.has(row.id)) count.working += 1;
    else if (waits.has(row.id)) count.waiting += 1;
    else if (row.face === "offline") count.offline += 1;
    else count.idle += 1;
  }
  const kinds: HubTally[] = [
    "working",
    "waiting",
    "idle",
    ...(count.offline > 0 ? ["offline" as const] : []),
  ];
  return kinds.map((kind) => ({ kind, count: count[kind] }));
}

/**
 * Everything that waits for the person on the Company page, without what they put off, and what of
 * it could not be read.
 */
export function useHubWaiting({
  board,
  asks,
  access,
  loading,
}: {
  board: HubBoard;
  /** How many Bots ask in their chats, without what the person put off. */
  asks: number;
  access: AccessRequestsState;
  /** The roster is still loading. */
  loading: boolean;
}) {
  const { t } = useTranslation();
  const decisions = usePendingDecisions();
  const { split } = usePutOffs();
  const pending = split(decisions.data?.decisions ?? [], decisionStanding).here;
  const blocked = split(board.data?.blocked ?? [], cardStanding).here;
  const requests = split(access.requests, requestStanding).here;
  const requestsUnread = access.status === "unreachable" || access.offline.length > 0;
  const quiet = pending.length === 0 && asks === 0 && blocked.length === 0 && requests.length === 0;
  const busy = decisions.isPending || board.isPending || loading;
  const boardUnread = board.data !== undefined && !board.data.boardRead;
  return {
    decisions,
    pending,
    blocked,
    requests,
    busy,
    quiet,
    /** Nothing waits and everything was read, so there is nothing to say. */
    settled: quiet && !busy && !decisions.isError && !boardUnread && !requestsUnread,
    boardUnread: boardUnread ? t("company.hub.boardUnread") : null,
    requestsUnread: requestsUnread
      ? access.offline.length
        ? t("messaging.request.partial", { count: access.offline.length })
        : t("messaging.request.unavailable")
      : null,
  };
}

/** One line of what happened: a settled decision or a published report, newest first. */
export type Happened = { key: string; at: number; botId: string | null; meta: string } & (
  | { kind: "decision"; view: DecisionView }
  | { kind: "report"; report: ReportSummary }
);

const RECENT_SHOWN = 4;

/** The latest decisions made and reports published, each with who was behind it and when. */
export function useHappened(botName: NameOfBot, time: (at: number, now: number) => string) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const settled = useQuery({
    ...orpc.company.decisions.queryOptions({ input: { status: "settled", limit: RECENT_SHOWN } }),
    meta: { ownErrorState: true },
  });
  const reports = useQuery({
    ...orpc.reports.state.queryOptions({ input: { limit: RECENT_SHOWN } }),
    meta: { ownErrorState: true },
  });
  const now = Date.now();
  const lines: Happened[] = [
    ...(settled.data?.decisions ?? []).map((view): Happened => {
      const at = view.settledAt ?? view.createdAt;
      const when = time(at, now);
      const who = view.bot ? botName(view.bot) : (view.settledBy?.name ?? view.actor.name);
      return {
        kind: "decision",
        key: `decision:${view.id}`,
        at,
        botId: view.bot,
        view,
        // The server's own records carry no name, so they show only when.
        meta: !who
          ? when
          : t(
              view.kind === "decision" && view.actor.kind === "bot"
                ? "company.hub.decided"
                : "company.hub.by",
              { name: who, when },
            ),
      };
    }),
    ...(reports.data?.reports ?? []).map((report): Happened => ({
      kind: "report",
      key: `report:${report.id}`,
      at: report.at,
      botId: report.botId,
      report,
      meta: t("company.hub.by", { name: botName(report.botId), when: time(report.at, now) }),
    })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, RECENT_SHOWN);
  return {
    busy: settled.isPending || reports.isPending,
    /** A list could not be read, so having no lines does not mean that nothing happened. */
    unread: settled.isError || reports.isError,
    lines,
  };
}

/** The Company page's line under its title: who works here, after the name; `dated` adds today. */
export function useCompanyIntro(name: string | null, headcount: string | null, dated: boolean) {
  const { t, i18n } = useTranslation();
  if (!headcount) return undefined;
  const counts = name ? t("company.named", { name, counts: headcount }) : headcount;
  if (!dated) return counts;
  const today = new Date();
  const language = i18n.resolvedLanguage ?? i18n.language;
  return t("company.dated", {
    counts,
    weekday: dateFormat(language, { weekday: "long" }).format(today),
    date: dateFormat(language, { day: "numeric", month: "long" }).format(today),
  });
}
