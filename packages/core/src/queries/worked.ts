import type { WhoWorked, Worked, WorkedDays } from "@novogent/api/schemas/worked";
import { joinList, useTranslation } from "@novogent/i18n";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import {
  dateFormat,
  workedDays,
  workedMarks,
  workedOrder,
  workLanes,
  type RosterRow,
  type WorkBar,
} from "../index.ts";
import { useApi } from "./api.ts";
import { useWaitingBots } from "./company-hub.ts";
import type { NameOfBot } from "./decisions.ts";
import { useHubBoard } from "./hub-board.ts";
import { useCostWords } from "./work-cost.ts";

const REFRESH_MS = 60_000;
/** A bar is never drawn shorter than this part of the period. */
const LEAST_SHARE = 1 / 150;

/** The times and names of stretches of work in words. */
export function useWorkedWords() {
  const { t, i18n } = useTranslation();
  const { title: titleOf } = useCostWords();
  const { language } = i18n;
  const clock = dateFormat(language, { hour: "2-digit", minute: "2-digit" });
  const weekday = dateFormat(language, { weekday: "short" });
  const long = dateFormat(language, { weekday: "long", day: "numeric", month: "long" });
  const title = (work: Worked): string => {
    const name =
      work.kind === "busy"
        ? t("activity.worked.busy")
        : titleOf({ kind: work.kind, name: work.name, review: work.review, state: work.state });
    return work.runs > 1 && work.kind === "routine"
      ? t("activity.worked.runs", { name, count: work.runs })
      : name;
  };
  return {
    title,
    /** A bar's own words: its work, or how many pieces share it. */
    bar: ({ work }: WorkBar): string =>
      work.length > 1 ? t("activity.worked.several", { count: work.length }) : title(work[0]),
    time: ({ from, to }: Pick<Worked, "from" | "to">): string => clock.formatRange(from, to),
    mark: ({ at, day }: { at: number; day: boolean }): string => (day ? weekday : clock).format(at),
    day: (at: number): string => long.format(at),
  };
}

/**
 * What each Bot worked on in the last day or week: the Bots that wait for the person first, each
 * with its bars, and the same work as one list by day for a narrow screen.
 */
export function useWhoWorked(days: WorkedDays, rows: readonly RosterRow[], botName: NameOfBot) {
  const { t, i18n } = useTranslation();
  const { orpc } = useApi();
  const query = useQuery({
    ...orpc.actions.worked.queryOptions({ input: { days } }),
    refetchInterval: REFRESH_MS,
    placeholderData: keepPreviousData,
    meta: { ownErrorState: true },
  });
  const waiting = useWaitingBots(useHubBoard(), rows);
  const { data } = query;
  const shown = useMemo(() => {
    if (!data) return null;
    const least = (data.until - data.since) * LEAST_SHARE;
    return {
      since: data.since,
      until: data.until,
      marks: workedMarks(data),
      byDay: workedDays(data.bots),
      lanes: new Map(data.bots.map(({ botId, work }) => [botId, workLanes(work, { least })])),
    };
  }, [data]);
  const bots: WhoWorked["bots"] = data ? workedOrder(data.bots, waiting) : [];
  return {
    query,
    shown,
    bots,
    /** The Bots that wait for the person, those that did not work lately too. */
    waiting: rows.filter(({ id }) => waiting.has(id)).map(({ id }) => id),
    missing: data?.missing.length
      ? t("activity.between.unread", {
          names: joinList(data.missing.map(botName), i18n.resolvedLanguage ?? i18n.language),
        })
      : null,
  };
}
