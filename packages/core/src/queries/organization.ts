import type { Bot } from "@novogent/api/schemas/bots";
import type { BudgetRule, BudgetState } from "@novogent/api/schemas/budget";
import type { HandOverResult, Organization, OrgMember } from "@novogent/api/schemas/organization";
import { joinList, useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { generateOperationKey } from "@orpc/tanstack-query";
import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import {
  keepsLine,
  keptBy,
  managerChoices,
  type OrgBranch,
  orgOrder,
  orgTree,
  type RosterRow,
  type rosterWords,
} from "../index.ts";
import { useApi } from "./api.ts";

type RosterWords = ReturnType<typeof rosterWords>;

/** The longest title a person's place in the chart may have. */
export const MEMBER_TITLE_MAX = 80;

/** The changes the page shows: the chart's lines, hand-overs, owners and who works with which Bot. */
export const CHART_SUBJECTS = [
  "member",
  "handover",
  "teamModel",
  "teamPause",
  "owner",
  "permissions",
  "account",
  "botAccess",
  "botLink",
  "botReach",
  "channelReader",
  "restoredAccess",
] as const;

/** What the chart shows beside each member: the Bots, what each is doing now, and who is reading. */
export interface ChartView {
  chart: Organization;
  bots: ReadonlyMap<string, Bot>;
  rows: ReadonlyMap<string, RosterRow>;
  /** The signed-in person's member key. */
  self: string | null;
  /** The time the roster rows were worked out at, for relative times. */
  now: number;
}

/** The chart with the Bots and budgets drawn on it; `view` is null until the chart is read. */
export function useOrganization({
  rows,
  now,
  personId,
}: {
  rows: readonly RosterRow[];
  now: number;
  personId: string | undefined;
}) {
  const { orpc } = useApi();
  const quiet = { meta: { ownErrorState: true } };
  const chart = useQuery({ ...orpc.organization.chart.queryOptions(), ...quiet });
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), ...quiet });
  const budget = useQuery({ ...orpc.budget.state.queryOptions(), ...quiet });
  const view = useMemo<ChartView | null>(
    () =>
      chart.data
        ? {
            chart: chart.data,
            bots: new Map((bots.data ?? []).map((bot) => [bot.id, bot])),
            rows: new Map(rows.map((row) => [row.id, row])),
            self: personId ? `person:${personId}` : null,
            now,
          }
        : null,
    [chart.data, bots.data, rows, now, personId],
  );
  return { chart, view, budget: budget.data };
}

/**
 * The chart as it is drawn: a spine of cards down its middle, then the branches its columns start
 * from. The spine opens with the one member at the top, or the owner when several are and the
 * owner reports to no one; the others with no line then hang from the owner, the company's head.
 * It runs on through each member that alone holds the level below and leads a team of its own.
 */
export function chartShape(chart: Organization): { spine: OrgBranch[]; columns: OrgBranch[] } {
  const tree = orgTree(chart.members);
  const owners = tree.filter((branch) => branch.member.superadmin);
  const head =
    tree.length === 1
      ? tree[0]
      : owners.length === 1 && owners[0]
        ? {
            member: owners[0].member,
            reports: [...owners[0].reports, ...tree.filter((branch) => branch !== owners[0])],
          }
        : undefined;
  if (!head) return { spine: [], columns: tree };
  const spine = [head];
  let level = head.reports;
  while (level.length === 1 && level[0] && level[0].reports.length > 0) {
    spine.push(level[0]);
    level = level[0].reports;
  }
  return { spine, columns: level };
}

/** Whether the chart draws `member` at its very top: the spine's head, or one of several there. */
function drawnAtTop(chart: Organization, member: OrgMember): boolean {
  const { spine, columns } = chartShape(chart);
  return spine.length > 0
    ? spine[0]?.member.key === member.key
    : columns.some((branch) => branch.member.key === member.key);
}

/** "7 Bots · 3 people", "2 Bots" or "1 person" for a group of members; null for none. */
export function useCrew(): (members: readonly OrgMember[]) => string | null {
  const { t } = useTranslation();
  return (members) => {
    const people = members.filter((member) => member.kind === "person").length;
    const bots = members.length - people;
    const botWords = t("company.botCount", { count: bots });
    const peopleWords = t("company.peopleCount", { count: people });
    if (bots > 0 && people > 0)
      return t("company.headcount", { bots: botWords, people: peopleWords });
    return bots > 0 ? botWords : people > 0 ? peopleWords : null;
  };
}

/** A member's line under their name: a person's title, a Bot's purpose, and "you" for the reader. */
export function useTitleLine(view: ChartView): (member: OrgMember) => string {
  const { t } = useTranslation();
  return (member) => {
    const title = member.title ?? t("company.organization.noTitle");
    return member.key === view.self ? t("company.organization.you", { title }) : title;
  };
}

/** How long a Bot has rested, in words. */
export function useIdleLine(words: RosterWords): (row: RosterRow, now: number) => string {
  const { t } = useTranslation();
  return (row, now) =>
    row.at !== null
      ? t("company.organization.idleSince", { when: words.time(row.at, now) })
      : t("company.organization.idle");
}

/** How many Bots of the chart work, wait for a person and rest; empty while no Bot is known. */
export function useStateCounts(
  view: ChartView,
): { key: "working" | "waiting" | "idle"; label: string; count: number }[] {
  const { t } = useTranslation();
  const rows = view.chart.members
    .filter((member) => member.kind === "bot")
    .flatMap((member) => view.rows.get(member.ref) ?? []);
  if (rows.length === 0) return [];
  return [
    {
      key: "working",
      label: t("roster.filter.working"),
      count: rows.filter((row) => keptBy("working", row.face)).length,
    },
    {
      key: "waiting",
      label: t("roster.filter.waitingForYou"),
      count: rows.filter((row) => keptBy("waiting", row.face)).length,
    },
    {
      key: "idle",
      label: t("company.organization.idle"),
      count: rows.filter((row) => row.face === "idle" || row.face === "done").length,
    },
  ];
}

/** What a member, or the team a person leads, spent this month, with the budget set for it. */
export interface MemberSpend {
  label: string;
  cents: number;
  rule: BudgetRule | undefined;
}

/** One member in full: what they do now, whom they report to, their team, what they keep and spend. */
export function useMemberDetail(
  view: ChartView,
  member: OrgMember,
  budget: BudgetState | undefined,
  words: RosterWords,
) {
  const { t, i18n } = useTranslation();
  const idle = useIdleLine(words);
  const { chart } = view;
  const row = member.kind === "bot" ? view.rows.get(member.ref) : undefined;
  const manager = member.reportsTo
    ? chart.members.find((each) => each.key === member.reportsTo)
    : undefined;
  const team = chart.members.filter((each) => each.reportsTo === member.key);

  const status = (() => {
    if (member.kind === "person") {
      const who =
        member.key === view.self
          ? t("company.organization.detail.you")
          : t("company.organization.detail.person");
      return member.superadmin ? t("company.organization.detail.ownerToo", { who }) : who;
    }
    if (!row) return null;
    if (row.subtitle.kind === "ask") return words.need(row.subtitle.need);
    if (row.face === "offline") return words.subtitle({ kind: "unreachable" });
    if (row.subtitle.kind === "activity" || row.subtitle.kind === "elsewhere")
      return words.subtitle(row.subtitle);
    return idle(row, view.now);
  })();

  const spend = ((): MemberSpend | null => {
    if (!budget) return null;
    if (member.kind === "bot") {
      const own = budget.bots.find((each) => each.botId === member.ref);
      return {
        label: t("company.organization.detail.spent"),
        cents: Math.round((own?.spent ?? 0) * 100),
        rule: budget.rules.find((each) => each.botId === member.ref),
      };
    }
    const owned = budget.teams.find((each) => each.lead === member.key);
    if (!owned) return null;
    return {
      label: t("company.organization.detail.teamSpent"),
      cents: Math.round(owned.spent * 100),
      rule: budget.rules.find((each) => each.team === member.key),
    };
  })();

  return {
    row,
    status,
    reportsTo: manager
      ? `${manager.name} · ${manager.title ?? t("company.organization.noTitle")}`
      : drawnAtTop(chart, member)
        ? t("company.organization.detail.top")
        : t("company.organization.detail.noLine"),
    team:
      team.length > 0
        ? joinList(
            team.map((each) => each.name),
            i18n.language,
          )
        : null,
    keeps: member.keeps ? keepsLine(member.keeps).split("; ") : [],
    spend,
    /** Whether the member leads a team, which can be handed over. */
    leads: chart.teams.includes(member.key),
  };
}

/** Whom a member may report to, nobody first, as a list of choices. */
export function useManagerOptions(
  chart: Organization,
  member: OrgMember,
): { value: string; label: string; hint: string }[] {
  const { t } = useTranslation();
  return [
    {
      value: "",
      label: t("company.organization.sheet.nobody"),
      hint: t("company.organization.sheet.nobodyHint"),
    },
    ...managerChoices(chart.members, member.key).map((choice) => ({
      value: choice.key,
      label: choice.name,
      hint: choice.title ?? t("company.organization.noTitle"),
    })),
  ];
}

/** Saves a member's place; the superadmin only. The change log keeps it with its undo. */
export function useSaveMember(onSaved: (before: Organization | undefined) => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof client.organization.set>[0]) =>
      client.organization.set(input),
    onSuccess: (next) => {
      const key = orpc.organization.chart.queryKey();
      const before = queryClient.getQueryData(key);
      queryClient.setQueryData(key, next);
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      onSaved(before);
    },
    onError: (error) =>
      tell({
        tone: "error",
        text:
          error instanceof ORPCError && error.code === "CYCLE"
            ? t("company.organization.sheet.loop")
            : t("company.organization.sheet.saveFailed"),
      }),
  });
}

/**
 * A member's place as the superadmin edits it: whom they report to and, for a person, their title,
 * for a Bot what it keeps. A Bot's title is its description, edited on its page.
 */
export function useMemberForm(chart: Organization, member: OrgMember, onSaved: () => void) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const [title, setTitle] = useState(member.kind === "person" ? (member.title ?? "") : "");
  const [reportsTo, setReportsTo] = useState(member.reportsTo ?? "");
  const [keeps, setKeeps] = useState(member.keeps ?? "");
  const options = useManagerOptions(chart, member);
  const save = useSaveMember(() => {
    tell({ text: t("company.organization.sheet.saved") });
    onSaved();
  });
  return {
    title,
    setTitle,
    keeps,
    setKeeps,
    reportsTo,
    setReportsTo,
    options,
    saving: save.isPending,
    save: () => {
      if (save.isPending) return;
      save.mutate({
        key: member.key,
        reportsTo: reportsTo === "" ? null : reportsTo,
        ...(member.kind === "person"
          ? { title: title.trim() === "" ? null : title.trim() }
          : { keeps: keeps.trim() === "" ? null : keeps.trim() }),
      });
    },
  };
}

/**
 * Rereads what a hand-over, or its undo, moved: the chart, the budgets and the memories. Its keys
 * are written by path, so the undo of the change log reaches it with nothing but the query client.
 */
export function rereadHandedOver(queryClient: QueryClient): void {
  for (const path of [["organization", "chart"], ["budget"], ["memory"]])
    void queryClient.invalidateQueries({ queryKey: generateOperationKey(path) });
}

/**
 * Hands the team `member` leads to another member: its lines, its team budget and its memory move
 * as one change, undone as one from the change log. `onDone` runs when everything moved; facts
 * that could not move keep the form open, so a second hand-over moves them.
 */
export function useHandOver(
  chart: Organization,
  member: OrgMember,
  {
    onDone,
    onMoved,
  }: {
    onDone: () => void;
    /** Says what moved: that the team has a new lead, then the parts of it. */
    onMoved: (title: string, summary: string | undefined) => void;
  },
) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const [to, setTo] = useState("");
  const [factsLeft, setFactsLeft] = useState(0);
  const lead = chart.members.find((each) => each.key === to);
  const said = (result: HandOverResult, names: { from: string; to: string }) =>
    [
      result.lines > 0 ? t("company.organization.handOver.lines", { count: result.lines }) : null,
      result.budget === "moved" ? t("company.organization.handOver.budgetMoved") : null,
      result.budget === "kept" ? t("company.organization.handOver.budgetKept", names) : null,
      result.facts > 0 ? t("company.organization.handOver.facts", { count: result.facts }) : null,
      result.factsLeft > 0
        ? t("company.organization.handOver.factsLeft", { count: result.factsLeft })
        : null,
    ]
      .filter(Boolean)
      .join(" ");
  const handOver = useMutation({
    mutationFn: () => client.organization.handOver({ from: member.key, to }),
    onSuccess: (result) => {
      queryClient.setQueryData(orpc.organization.chart.queryKey(), result.chart);
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      rereadHandedOver(queryClient);
      const names = { from: member.name, to: lead?.name ?? "" };
      onMoved(t("company.organization.handOver.done", names), said(result, names) || undefined);
      setFactsLeft(result.factsLeft);
      if (result.factsLeft === 0) onDone();
    },
    onError: (error) => {
      const code = error instanceof ORPCError ? error.code : null;
      tell({
        tone: "error",
        text:
          code === "NOTHING_TO_HAND_OVER"
            ? t("company.organization.handOver.nothing", { name: member.name })
            : code === "CYCLE"
              ? t("company.organization.sheet.loop")
              : code === "NOT_FOUND"
                ? t("company.organization.handOver.missing")
                : t("company.organization.handOver.failed"),
      });
    },
  });
  return {
    to,
    setTo,
    lead,
    factsLeft,
    options: orgOrder(chart.members)
      .map((node) => node.member)
      .filter((each) => each.key !== member.key)
      .map((choice) => ({
        value: choice.key,
        label: choice.name,
        hint: choice.title ?? t("company.organization.noTitle"),
      })),
    busy: handOver.isPending,
    run: () => {
      if (lead && !handOver.isPending) handOver.mutate();
    },
  };
}
