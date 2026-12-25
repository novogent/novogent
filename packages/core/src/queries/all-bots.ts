import type { RosterWork } from "@novogent/api/schemas/roster";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { findIn } from "../chat/find.ts";
import { type BudgetStanding, budgetStanding, COMPANY_SCOPE } from "../company/budget.ts";
import type { RosterLayout } from "../react/use-roster-layout.ts";
import type { RosterState } from "../react/use-roster.ts";
import { keptBy, type RosterFace, type RosterRow, waitingTopics } from "../roster.ts";
import { type MachineText, rosterWords } from "../roster-words.ts";
import { useApi } from "./api.ts";

/** Which cards the All Bots page keeps: every Bot, the Bots in one state, or one section's. */
export type BotsFilter = "all" | "working" | "waiting" | "idle" | `section:${string}`;

const RESTING: ReadonlySet<RosterFace> = new Set(["idle", "done"]);

export const sectionFilter = (id: string) => `section:${id}` as const;

/** Whether a Bot's card stays under the filter; an unreachable Bot is in no state's. */
export function keepsBot(filter: BotsFilter, row: RosterRow): boolean {
  if (filter === "all") return true;
  if (filter === "working" || filter === "waiting") return keptBy(filter, row.face);
  if (filter === "idle") return RESTING.has(row.face);
  return row.sectionId === filter.slice("section:".length);
}

/** What a Bot spent this month: undefined while the budgets load, null when they cannot be read. */
export type BotSpend = BudgetStanding | null | undefined;

/**
 * The All Bots page: the Bots a search (by name, machine, role or section) and a pill keep, and what
 * each and the company spent this month. `pills` says whether the page draws the pills at all.
 */
export function useAllBots({
  roster,
  layout,
  machines,
  pills,
}: {
  roster: RosterState;
  layout: RosterLayout;
  machines: ReadonlyMap<string, MachineText>;
  pills: boolean;
}) {
  const { t } = useTranslation();
  const { orpc } = useApi();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<BotsFilter>("all");
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const sections = useMemo(
    () => new Map(roster.sections.map((section) => [section.id, section.name])),
    [roster.sections],
  );
  const searched = query.trim();
  const matched = useMemo(() => {
    if (!searched) return roster.rows;
    // A search includes the machine label shown on the card.
    const words = (row: RosterRow) =>
      [
        row.bot.name,
        row.bot.description,
        row.sectionId ? sections.get(row.sectionId) : undefined,
        machines.get(row.id)?.label,
      ]
        .filter(Boolean)
        .join("\n");
    return roster.rows.filter((row) => findIn(words(row), searched).length > 0);
  }, [roster.rows, sections, machines, searched]);
  const shelves = layout.sections.filter((section) =>
    roster.rows.some((row) => row.sectionId === section.id),
  );
  // A section deleted while its pill was chosen leaves every Bot shown.
  const active: BotsFilter =
    pills && (!filter.startsWith("section:") || shelves.some((s) => sectionFilter(s.id) === filter))
      ? filter
      : "all";
  const shown = matched.filter((row) => keepsBot(active, row));
  return {
    query,
    setQuery,
    matched,
    /** The sections that hold a Bot, each with a pill. */
    shelves,
    active,
    setFilter,
    shown,
    /** Nothing narrows the page. */
    whole: !searched && active === "all",
    /** Why no card is left. */
    none: searched
      ? t("bots.noMatch", { query: searched })
      : active === "working"
        ? t("roster.filter.noneWorking")
        : active === "waiting"
          ? t("roster.filter.noneWaiting")
          : t("bots.noneIdle"),
    sectionOf: (row: RosterRow) => (row.sectionId ? (sections.get(row.sectionId) ?? null) : null),
    company: budget.data ? budgetStanding(budget.data, COMPANY_SCOPE) : null,
    spendOf: (row: RosterRow): BotSpend =>
      budget.data
        ? budgetStanding(budget.data, { botId: row.id, team: null })
        : budget.isError
          ? null
          : undefined,
  };
}

/**
 * What a Bot does now, in words: what its chat waits for, its running step, its work elsewhere (a
 * board task with its steps done), or when it last moved. `groupName` names a group by its id.
 */
export function useBotNow(
  row: RosterRow,
  now: number,
  groupName: (id: string | null) => string | undefined,
) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const words = useMemo(
    () => rosterWords((key, values) => t(key, values ?? {}), language),
    [t, language],
  );
  const { chat, work } = row.now;
  const elsewhere: RosterWork | undefined = waitingTopics(work).at(0) ?? work[0];
  const card = !chat && elsewhere?.kind === "task" ? elsewhere.card : null;
  const steps = card?.progress && card.progress.total > 0 ? card.progress : null;
  const need = chat?.kind === "ask" ? chat.need : null;
  const line = need
    ? (need.detail ?? words.need(need))
    : chat?.kind === "activity"
      ? words.activity(chat.activity)
      : elsewhere
        ? words.work(elsewhere, groupName(elsewhere.groupId))
        : row.face === "offline"
          ? t("roster.line.unreachable")
          : row.subtitle.kind === "message"
            ? row.subtitle.text
            : row.subtitle.kind === "failed" || row.subtitle.kind === "carriesOn"
              ? words.subtitle(row.subtitle)
              : t(row.face === "done" ? "roster.now.done" : "roster.now.idle");
  const meta =
    chat?.kind === "ask" && chat.more > 0
      ? t("roster.now.more", { count: chat.more })
      : !chat && elsewhere?.waiting && !(elsewhere.kind === "chat" && elsewhere.topic)
        ? t("roster.work.waitingThere")
        : steps && card
          ? t("bots.summary.boardSteps", {
              title: card.title,
              done: steps.done,
              count: steps.total,
            })
          : card
            ? t("bots.summary.board", { title: card.title })
            : !chat && !elsewhere && row.at !== null && row.face !== "offline"
              ? words.time(row.at, now)
              : null;
  return {
    need,
    /** It works at this moment. */
    live: chat?.kind === "activity" || (!chat && elsewhere !== undefined && !elsewhere.waiting),
    line,
    meta,
    steps,
  };
}
