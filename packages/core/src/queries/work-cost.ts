import type { UsageHistory, UsageWindow } from "@novogent/api/schemas/budget";
import type {
  CostlyWork,
  WorkCost,
  WorkCostInput,
  WorkLine,
  WorkUsage,
} from "@novogent/api/schemas/work-cost";
import { joinList, useTranslation } from "@novogent/i18n";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useApi } from "./api.ts";
import type { UsageRow } from "./budget.ts";
import { useChatWords } from "./chat-words.ts";
import type { NameOfBot } from "./decisions.ts";
import { useNumbers } from "./settings-numbers.ts";

const LIVE_MS = 10_000;
const CALM_MS = 60_000;
const DAY_SECONDS = 86_400;

/**
 * The usage of the last `days` by the work it was for, which only whoever may see the company's
 * costs reads; the period before stays while one loads.
 */
export function useWorkUsage(days: UsageWindow, enabled = true) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.budget.workUsage.queryOptions({ input: { days } }),
    enabled,
    placeholderData: keepPreviousData,
    meta: { ownErrorState: true },
  });
}

/** What one piece of work cost, read again often while it is `live`: a run is going. */
export function useWorkCost(input: WorkCostInput, { live = false }: { live?: boolean } = {}) {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.budget.workCost.queryOptions({ input }),
    refetchInterval: live ? LIVE_MS : CALM_MS,
    meta: { ownErrorState: true },
  });
}

/** Whether a line has anything to show: some model was called. */
export const costSomething = (line: Pick<WorkLine, "calls">): boolean => line.calls > 0;

/** Costs and pieces of work in words. A cost says what it leaves out: "at least", or a plan's use. */
export function useCostWords() {
  const { t } = useTranslation();
  const numbers = useNumbers();
  const tokens = (line: Pick<WorkLine, "tokens" | "calls">) =>
    t("company.usage.tokens", {
      input: numbers.count(line.tokens.input),
      output: numbers.count(line.tokens.output),
      calls: numbers.count(line.calls),
    });
  const cost = (line: WorkLine): string => {
    if (line.cost > 0)
      return line.unpriced
        ? t("company.usage.work.atLeast", { cost: numbers.cost(line.cost) })
        : numbers.cost(line.cost);
    if (line.unpriced) return t("company.usage.work.noPrice");
    return line.included ? t("company.usage.work.included") : numbers.cost(0);
  };
  /** A plan's use has no price, so its tokens stand for it. */
  const detailed = (line: WorkLine): string =>
    line.cost === 0 && costSomething(line) ? `${cost(line)} · ${tokens(line)}` : cost(line);
  const nameOf = (work: Pick<CostlyWork, "name" | "review">) =>
    work.review ? t(`company.reports.kind.${work.review}`) : work.name;
  const title = (work: Pick<CostlyWork, "kind" | "name" | "review" | "state">): string => {
    const talk = work.kind === "chat" || work.kind === "topic" || work.kind === "group";
    if (work.state === "private" && talk) return t("company.usage.work.private");
    if (work.state === "gone") return t(`company.usage.work.gone.${work.kind}`);
    return nameOf(work) ?? t(`company.usage.work.unnamed.${work.kind}`);
  };
  /** The work inside a sentence about a day's cost. */
  const cause = (work: CostlyWork, botName: NameOfBot): string => {
    const bot = botName(work.botIds[0] ?? null);
    const name = work.state === "open" ? nameOf(work) : null;
    if (name && work.kind !== "chat")
      return t("company.usage.work.mainly", {
        work: t(`company.usage.work.cause.${work.kind}`, { name }),
      });
    const talk = work.kind === "chat" || work.kind === "topic" || work.kind === "group";
    const key = talk && work.state !== "open" ? "private" : work.kind;
    return t("company.usage.work.mainly", {
      work: t(`company.usage.work.causeUnnamed.${key}`, { bot }),
    });
  };
  return { cost, detailed, tokens, title, cause };
}

/** A period's total in words, "at least" once its work is known to hold calls without a price. */
export function useUsageTotal({ days, total }: Pick<UsageHistory, "days" | "total">): string {
  const { cost } = useCostWords();
  const work = useWorkUsage(days);
  const kinds = work.data?.days === days ? work.data.byKind : [];
  return cost({
    ...total,
    included: kinds.some((line) => line.included),
    unpriced: kinds.some((line) => line.unpriced),
  });
}

/**
 * What made most of `day`, "mainly the ... routine"; null when no one piece of work did, and for
 * a reader who may not see the company's costs (`enabled`).
 */
export function useDayCause(
  days: UsageWindow,
  day: string | null,
  botName: NameOfBot,
  enabled: boolean,
) {
  const { cause } = useCostWords();
  const usage = useWorkUsage(days, enabled);
  if (!day || usage.isPlaceholderData) return null;
  const found = usage.data?.causes.find((each) => each.day === day);
  return found ? cause(found.work, botName) : null;
}

/** One of the costliest pieces of work, with what it opens; null when the reader may not open it. */
export interface WorkRow extends UsageRow {
  opens: { kind: CostlyWork["kind"]; botId: string; id: string | null } | null;
}

/** A period by its work in words: a row per kind, the costliest pieces, and what the sums miss. */
export function useWorkUsageWords(usage: WorkUsage, botName: NameOfBot) {
  const { t, i18n } = useTranslation();
  const numbers = useNumbers();
  const words = useCostWords();
  return {
    kinds: usage.byKind
      .filter((line) => costSomething(line) || line.cost > 0)
      .map((line): UsageRow => ({
        key: line.kind,
        title: t(`company.usage.work.kinds.${line.kind}`),
        subtitle: words.tokens(line),
        detail: words.cost(line),
      })),
    top: usage.top.map((work, index): WorkRow => {
      const [botId] = work.botIds;
      return {
        key: `${work.kind}-${work.id ?? index}`,
        title: words.title(work),
        subtitle: [joinList(work.botIds.map(botName), i18n.language), words.tokens(work)].join(
          " · ",
        ),
        detail: words.cost(work),
        opens: work.state === "open" && botId ? { kind: work.kind, botId, id: work.id } : null,
      };
    }),
    deleted:
      usage.deleted > 0
        ? t("company.usage.work.deleted", { cost: numbers.cost(usage.deleted) })
        : null,
  };
}

/** A routine's cost over its period in words: the sum, its runs and what one takes on average. */
export function useRoutineCost(cost: WorkCost | undefined) {
  const { t } = useTranslation();
  const words = useCostWords();
  if (!cost) return null;
  const { total, runs } = cost;
  const each = new Map(cost.latest.map((run) => [run.id, run]));
  return {
    total: runs > 0 ? words.cost(total) : t("company.usage.work.nothing"),
    note:
      runs === 0
        ? null
        : [
            t("company.usage.work.runs", { count: runs }),
            total.cost > 0
              ? t("company.usage.work.average", {
                  cost: words.cost({ ...total, cost: total.cost / runs }),
                })
              : words.tokens(total),
          ].join(" · "),
    /** What these runs cost together; null for runs that called no model or are not on record. */
    ofRuns: (ids: readonly string[]): string | null => {
      const found = ids.flatMap((id) => each.get(id) ?? []).filter(costSomething);
      const [first] = found;
      if (!first) return null;
      return words.cost({
        ...first,
        cost: found.reduce((sum, run) => sum + run.cost, 0),
        included: found.some((run) => run.included),
        unpriced: found.some((run) => run.unpriced),
      });
    },
  };
}

/** A card's cost, time at work and time waiting as one line; null before a Bot worked on it. */
export function useCardCost(cost: WorkCost | undefined): string | null {
  const { t } = useTranslation();
  const words = useCostWords();
  const { duration } = useChatWords();
  if (!cost) return null;
  const { total, time } = cost;
  if (!costSomething(total) && !time?.worked) return null;
  const long = (ms: number) => {
    const seconds = ms / 1000;
    return seconds >= 2 * DAY_SECONDS
      ? t("company.usage.days", { count: Math.round(seconds / DAY_SECONDS) })
      : duration(seconds);
  };
  return [
    costSomething(total) ? words.detailed(total) : null,
    time?.worked ? t("company.usage.work.worked", { duration: long(time.worked) }) : null,
    time?.waited ? t("company.usage.work.waited", { duration: long(time.waited) }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The cost of each Bot in a group as a bar's share of the costliest one's. */
export function useBotCosts(cost: WorkCost, botName: NameOfBot) {
  const { t } = useTranslation();
  const words = useCostWords();
  const top = Math.max(...cost.byBot.map((line) => line.cost), 0);
  // Bots on a plan cost nothing, so their tokens say who did the most.
  const used = ({ tokens }: WorkLine) => tokens.input + tokens.output;
  const most = Math.max(...cost.byBot.map(used), 1);
  return cost.byBot.map((line) => ({
    botId: line.botId,
    name: line.botId ? botName(line.botId) : t("company.usage.work.otherBots"),
    cost: words.cost(line),
    tokens: words.tokens(line),
    share: top > 0 ? line.cost / top : used(line) / most,
  }));
}

/** The question a person asks the Bot about a cost, put in its chat unsent. */
export function useAskWhy() {
  const { t } = useTranslation();
  const words = useCostWords();
  return (kind: "routine" | "card" | "group", name: string, cost: WorkLine): string =>
    t(`company.usage.work.why.${kind}`, { name: name.slice(0, 200), cost: words.cost(cost) });
}
