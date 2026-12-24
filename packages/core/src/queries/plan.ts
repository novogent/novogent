import type { ApplyStep, PlanPlacement, PlanState, PlanView } from "@novogent/api/schemas/plans";
import { PLAN_MAIN } from "@novogent/api/schemas/template-format";
import { joinList, useTranslation } from "@novogent/i18n";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { describeWhen, readableName, type RosterState } from "../index.ts";
import { useApi } from "./api.ts";
import type { HomeChoiceState } from "./bots-home.ts";
import { useMoney } from "./budget.ts";
import { useGoalNumber } from "./goals.ts";
import { useRoutineWords } from "./routines.ts";

export type PlanBot = PlanView["bots"][number];
export type PlanRoutine = PlanView["routines"][number];

/** Where a plan stands, for its page and the Company row. */
export type PlanStage = "draft" | "ready" | "applying" | "applied" | "missed";

export function planStage(state: PlanState): PlanStage {
  if (state.steps) return "applying";
  if (state.appliedAt !== null) return state.problems.length > 0 ? "missed" : "applied";
  return state.ready ? "ready" : "draft";
}

/**
 * The company's plan, null without one. The main Bot writes it as files and the server brings it
 * in, and neither tells the page, so it asks again: often while it comes in, now and then while it
 * is a draft.
 */
export function usePlan(watch = false): UseQueryResult<PlanState | null> {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.plans.read.queryOptions(),
    meta: { ownErrorState: true },
    refetchInterval: ({ state: { data } }) =>
      data?.steps ? 2000 : watch && data && data.appliedAt === null ? 8000 : false,
  });
}

/**
 * The plan's row on the Company page: the plan where there is one, else what it starts from.
 * `bot` is the main Bot's name and `time` says a moment as the roster does.
 */
export function usePlanRow(
  bot: string,
  time: (at: number, now: number) => string,
): { to: "/company/plan" | "/company/templates"; title: string; line: string } {
  const { t } = useTranslation();
  const plan = usePlan();
  if (!plan.data)
    return {
      to: "/company/templates",
      title: t("plan.rowTemplates"),
      line: t("plan.rowTemplatesDetail"),
    };
  const line = {
    draft: t("plan.rowDraft", { bot }),
    ready: t("plan.rowReady"),
    applying: t("plan.rowApplying"),
    applied: t("plan.rowApplied", { when: time(plan.data.appliedAt ?? 0, Date.now()) }),
    missed: t("plan.rowMissed", { count: plan.data.problems.length }),
  }[planStage(plan.data)];
  return { to: "/company/plan", title: t("plan.row"), line };
}

/** When a plan's routine runs, and that a script decides first where one does. */
export function usePlanRun(): (routine: PlanRoutine) => string {
  const { t } = useTranslation();
  const { words } = useRoutineWords();
  return (routine) => {
    const schedule = describeWhen(routine.when, words);
    return routine.checked ? t("botEditor.comes.checked", { schedule }) : schedule;
  };
}

/** A plan's team as its page groups it, with each one's name and routines. */
export function planTeam(view: PlanView, mainName: string) {
  return {
    now: view.bots.filter((bot) => bot.start === "now" || bot.botId),
    later: view.bots.filter((bot) => bot.start === "later" && !bot.botId),
    nameOf: (id: string | null) =>
      !id || id === PLAN_MAIN ? mainName : (view.bots.find((bot) => bot.id === id)?.name ?? id),
    runsOf: (id: string) => view.routines.filter((routine) => routine.bot === id),
  };
}

/** One row of a plan's lists: what it is and, under it, what it says. */
export interface PlanLine {
  title: string;
  line?: string;
}

/** What the Bots may do alone and what always comes to a person, with the limits on spending. */
export function usePlanRules(view: PlanView, mainName: string): PlanLine[] {
  const { t } = useTranslation();
  const money = useMoney();
  const { policy, budgets } = view;
  const { nameOf } = planTeam(view, mainName);
  return [
    ...(policy.act ? [{ title: t("plan.rules.act"), line: policy.act }] : []),
    ...(policy.record ? [{ title: t("plan.rules.record"), line: policy.record }] : []),
    ...(policy.closedList.length > 0
      ? [{ title: t("plan.rules.ask"), line: policy.closedList.join(" · ") }]
      : []),
    ...(policy.spendLimitCents === null
      ? []
      : [{ title: t("plan.rules.limit", { amount: money(policy.spendLimitCents) }) }]),
    ...(policy.holdSends === null
      ? []
      : [{ title: t(policy.holdSends ? "plan.rules.held" : "plan.rules.sent") }]),
    ...(policy.advice === null
      ? []
      : [
          {
            title: t("company.policy.advice.question"),
            line: t(`company.policy.advice.${policy.advice}Name`),
          },
        ]),
    ...(policy.reviewBot === null
      ? []
      : [{ title: t("plan.rules.reviews", { bot: nameOf(policy.reviewBot) }) }]),
    ...budgets.map(({ of, bot, limitCents }) => ({
      title:
        of === "company"
          ? t("plan.rules.budgetCompany")
          : of === "team"
            ? t("plan.rules.budgetTeam", { bot: nameOf(bot) })
            : nameOf(bot),
      line: t("plan.rules.month", { amount: money(limitCents) }),
    })),
  ];
}

/** What else comes with the plan: the views, the group chats and the records it starts. */
export function usePlanBrings(view: PlanView): PlanLine[] {
  const { t, i18n } = useTranslation();
  return [
    { title: t("botEditor.comes.views"), names: view.views.map(({ name }) => name) },
    { title: t("plan.brings.groups"), names: view.groups.map(({ name }) => name) },
    { title: t("plan.brings.records"), names: view.records.map(({ name }) => name) },
  ].flatMap(({ title, names }) =>
    names.length > 0 ? [{ title, line: joinList(names, i18n.language) }] : [],
  );
}

/** How many Bots start, how often routines run in a week and how many runs use the model. */
export function usePlanFigures(view: PlanView) {
  const { t } = useTranslation();
  const number = useGoalNumber();
  const { bots, runs, waking } = view.cost.start;
  return (
    [
      ["bots", bots],
      ["runs", runs],
      ["waking", waking],
    ] as const
  ).map(([id, value]) => ({
    id,
    label: t(`plan.figures.${id}`, { count: Math.round(value) }),
    value: number(Math.round(value)),
  }));
}

const CHANGED_PARTS = [
  "main",
  "bots",
  "goals",
  "routines",
  "skills",
  "views",
  "groups",
  "policy",
  "budgets",
  "records",
  "files",
] as const;

/** A part of the plan as a person reads it: what it is, then its own name where it has one. */
export function usePlanPart(): (
  part: string,
  name: string | null,
) => { label: string; name: string | null } {
  const { t } = useTranslation();
  return (part, name) => {
    const owner = part.split(".")[0];
    const of = CHANGED_PARTS.find((each) => each === owner) ?? "other";
    return {
      label: t(`plan.changes.part.${of}`),
      name: name && of === "skills" ? readableName(name) : name,
    };
  };
}

export type PlanRole = PlanPlacement["roles"][number];

/**
 * Where each Bot that starts goes, and what keeps one from its computer. Roles nobody chose for
 * stay with the server, which knows where a previous run put each Bot. `options` are the computers
 * on the roster.
 */
export function usePlanPlacement(
  view: PlanView,
  enabled: boolean,
  roster: RosterState,
  options: HomeChoiceState["options"],
) {
  const { orpc } = useApi();
  const [picked, setPicked] = useState<Record<string, string>>({});
  const starting = view.bots.filter((bot) => bot.start === "now");
  const homes = Object.fromEntries(
    Object.entries(picked).filter(([id]) => starting.some((bot) => bot.id === id && !bot.botId)),
  );
  const input = { homes };
  const query = useQuery({
    ...orpc.plans.placement.queryOptions({
      input,
      queryKey: [
        ...orpc.plans.placement.queryKey({ input }),
        view.id,
        view.version,
        starting.map(({ id, role, botId, skills }) => [id, role, botId, skills]),
        roster.rows.map(({ bot }) => `${bot.id}:${bot.machine?.state ?? ""}`).sort(),
      ],
    }),
    enabled: enabled && roster.status === "ready",
    placeholderData: keepPreviousData,
    retry: 1,
    meta: { ownErrorState: true },
  });
  const roles = (query.data?.roles ?? []).map((role): PlanRole => {
    if (query.isPlaceholderData && Object.hasOwn(homes, role.id)) {
      return { ...role, home: homes[role.id] ?? role.home, issue: null };
    }
    const option = options.get(role.home);
    if (!role.issue && (!option || option.disabled)) return { ...role, issue: "offline" };
    return role;
  });
  const failed =
    query.isError ||
    query.isPaused ||
    (roster.status !== "ready" && roster.status !== "loading") ||
    (query.isSuccess &&
      !query.isPlaceholderData &&
      starting.some((bot) => !roles.some((role) => role.id === bot.id)));
  const checking =
    enabled && !failed && (roster.status === "loading" || query.isFetching || query.isPending);
  const multiple = options.size > 1;
  return {
    homes,
    enabled,
    failed,
    checking,
    blocked: failed || roles.some((role) => role.issue !== null),
    roles,
    /** The roles a person has something to see or choose about. */
    visible: roles.filter((role) => multiple || role.issue || (role.botId && !role.locked)),
    multiple,
    choose: (id: string, home: string) => setPicked((old) => ({ ...old, [id]: home })),
    retry: () => (roster.status === "ready" ? void query.refetch() : roster.retry()),
  };
}

export type PlanPlacementState = ReturnType<typeof usePlanPlacement>;

/**
 * The open plan: where it stands and what stands beside its press in words, bringing it in, and
 * moving a Bot between who starts and who joins later. `bot` is the main Bot's name.
 */
export function usePlanPage({
  state,
  view,
  bot,
  roster,
  options,
}: {
  state: PlanState;
  view: PlanView;
  bot: string;
  roster: RosterState;
  options: HomeChoiceState["options"];
}) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  const owner = access.data?.superadmin === true;
  const stage = planStage(state);
  const { steps } = state;
  const errors = state.issues.filter((issue) => issue.level === "error").length;
  const joining = view.bots.filter((each) => each.start === "now" && !each.botId);
  const refresh = () => queryClient.invalidateQueries({ queryKey: orpc.plans.key() });

  // What the plan made shows across the app, so every screen reads again once its run is over.
  const wasRunning = useRef(false);
  const running = steps !== null;
  useEffect(() => {
    if (wasRunning.current && !running) void queryClient.invalidateQueries();
    wasRunning.current = running;
  }, [running, queryClient]);

  const apply = useMutation({
    mutationFn: (homes: Record<string, string>) => client.plans.apply({ homes }),
    onSettled: refresh,
    onError: () => tell({ tone: "error", text: t("plan.applyFailed") }),
  });
  const setBot = useMutation({
    mutationFn: (to: { id: string; name: string; start: "now" | "later" }) =>
      client.plans.setBot({ id: to.id, start: to.start }),
    onSettled: refresh,
    onError: (_, to) => tell({ tone: "error", text: t("plan.team.setFailed", { bot: to.name }) }),
  });

  const press =
    stage === "missed"
      ? t("plan.retry")
      : stage !== "applied"
        ? t("plan.apply")
        : joining.length > 0
          ? t("plan.applyMore", { count: joining.length })
          : null;
  const placement = usePlanPlacement(
    view,
    owner && !running && !!press && !errors,
    roster,
    options,
  );
  const busy = setBot.isPending || apply.isPending;
  const openLine = errors > 0 ? t("plan.open", { count: errors, bot }) : null;
  const note =
    openLine ??
    (placement.checking
      ? t("plan.placement.checking")
      : placement.enabled && placement.blocked
        ? t("plan.placement.blocked")
        : stage === "applied" && !press
          ? t("plan.applied")
          : t("plan.applyTakes"));
  const nameOf = (id: string | null) => view.bots.find((each) => each.id === id)?.name ?? id ?? "";
  const stepLabel = (step: ApplyStep) =>
    step.stage === "bot"
      ? t("plan.steps.bot", { bot: nameOf(step.bot) })
      : t(`plan.steps.${step.stage}`);
  const now = steps?.find((step) => step.state === "working");

  return {
    owner,
    stage,
    placement,
    busy,
    /** What brings the plan in says; null when there is nothing to bring in. */
    press,
    apply: () => apply.mutate(placement.homes),
    applying: apply.isPending,
    /** Nothing keeps the press from running now. */
    ready: errors === 0 && !busy && !placement.checking && !placement.blocked,
    note: press && access.data && !owner ? t("plan.ownerOnly") : note,
    /** What is still open in a plan that was agreed to before, for its owner. */
    warning: owner && stage !== "draft" ? openLine : null,
    /** The stages of the run going on, null when none is, and the one it is at. */
    steps:
      steps?.map((step) => ({
        id: step.bot ? `${step.stage}:${step.bot}` : step.stage,
        label: stepLabel(step),
        state: step.state,
      })) ?? null,
    running: now ? t("plan.steps.now", { step: stepLabel(now) }) : t("plan.steps.title"),
    /** The switch of one Bot of the team: starting now or joining later. */
    start: (each: PlanBot) => ({
      on: each.start === "now",
      busy: setBot.isPending && setBot.variables.id === each.id,
      disabled:
        busy ||
        placement.checking ||
        placement.roles.some((role) => role.id === each.id && role.locked),
      set: (on: boolean) =>
        setBot.mutate({ id: each.id, name: each.name, start: on ? "now" : "later" }),
    }),
  };
}
