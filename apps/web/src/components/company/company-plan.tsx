import type { PlanChangeView, PlanState, PlanView } from "@novogent/api/schemas/plans";
import { PLAN_MAIN, PLAN_OWNER } from "@novogent/api/schemas/template-format";
import { describeWhen, readableName } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { useMoney } from "@/components/company/budget";
import { useGoalNumber } from "@/components/company/goals";
import { Section } from "@/components/page";
import { useRoutineWords } from "@/components/routines/use-words";
import { useRosterWords } from "@/components/roster/words";
import { ListGroup, Row } from "@/components/settings/list";
import { useShell } from "@/components/shell/shell-context";
import { orpc } from "@/utils/orpc";

// The company's plan and a ready-made company draw the same parts: who works there, what each
// looks after, and the goals, rules and know-how that come with them.

type PlanBot = PlanView["bots"][number];
type PlanRoutine = PlanView["routines"][number];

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
export const usePlan = (watch = false) =>
  useQuery({
    ...orpc.plans.read.queryOptions(),
    meta: { ownErrorState: true },
    refetchInterval: ({ state: { data } }) =>
      data?.steps ? 2000 : watch && data && data.appliedAt === null ? 8000 : false,
  });

/** The main Bot, whom the plan's pages name and write to; null until the roster knows it. */
export function useMainBot(): { id: string; name: string } | null {
  return useShell().roster.rows.find((row) => row.bot.isDefault)?.bot ?? null;
}

/** The plan's row on the Company page: the plan where there is one, else what it starts from. */
export function usePlanRow(): {
  to: "/company/plan" | "/company/templates";
  title: string;
  line: string;
} {
  const { t } = useTranslation();
  const plan = usePlan();
  const bot = useMainBot()?.name ?? t("settings.mainBot.fallback");
  const { time } = useRosterWords();
  if (!plan.data)
    return {
      to: "/company/templates",
      title: t("plan.rowTemplates"),
      line: t("plan.rowTemplatesDetail"),
    };
  const stage = planStage(plan.data);
  const line = {
    draft: t("plan.rowDraft", { bot }),
    ready: t("plan.rowReady"),
    applying: t("plan.rowApplying"),
    applied: t("plan.rowApplied", { when: time(plan.data.appliedAt ?? 0, Date.now()) }),
    missed: t("plan.rowMissed", { count: plan.data.problems.length }),
  }[stage];
  return { to: "/company/plan", title: t("plan.row"), line };
}

/** A fact about a Bot: what it is, then its lines. */
function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-footnote text-ink-2">{name}</dt>
      <dd className="space-y-1 text-subhead text-pretty">{children}</dd>
    </div>
  );
}

/** A Bot's routines, each with when it runs. */
function Runs({ routines }: { routines: readonly PlanRoutine[] }) {
  const { t } = useTranslation();
  const { words } = useRoutineWords();
  return routines.map((routine) => {
    const schedule = describeWhen(routine.when, words);
    return (
      <p key={routine.id}>
        {routine.name}
        <span className="block text-footnote text-ink-2">
          {routine.checked ? t("botEditor.comes.checked", { schedule }) : schedule}
        </span>
      </p>
    );
  });
}

/**
 * One of the team: its face, name and job, then on a press what it looks after, does on its own
 * and needs. `trailing` holds the switch that decides when it joins.
 */
function Member({
  face,
  name,
  purpose,
  when,
  tag,
  trailing,
  children,
  id,
}: {
  id: string;
  face: ReactNode;
  name: string;
  purpose: string;
  /** For a Bot that joins later: the sentence that has to come true first. */
  when?: string | null;
  tag?: string | null;
  trailing?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const facts = useId();
  return (
    <li
      data-plan-bot={id}
      className="[--ng-separator-end:1rem] [--ng-separator-start:4.5rem] not-first:separator-t"
    >
      <div className="flex items-center gap-1 pe-3.5">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={facts}
          onClick={() => setOpen(!open)}
          className="flex min-h-17 min-w-0 flex-1 items-center gap-3 rounded-2xl px-4 py-3 text-start select-none hover:bg-fill-1 focus-visible:-outline-offset-2"
        >
          {face}
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate font-heading text-body font-medium compact:text-title">
                {name}
              </span>
              {tag ? (
                <span className="shrink-0 rounded-full bg-fill-1 px-2 py-0.5 text-caption text-ink-2">
                  {tag}
                </span>
              ) : null}
            </span>
            <span className="block text-footnote text-pretty text-ink-2">{purpose}</span>
            {when ? <span className="mt-1 block text-subhead text-pretty">{when}</span> : null}
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              "size-4.5 shrink-0 text-ink-3 transition-transform duration-200 motion-reduce:transition-none",
              open && "rotate-180",
            )}
          />
        </button>
        {trailing}
      </div>
      <dl id={facts} hidden={!open} className="space-y-3.5 ps-18 pe-4 pt-1 pb-4">
        {children}
      </dl>
    </li>
  );
}

/** The plan's team: who starts, the main Bot first, then who joins later and on what. */
function Team({
  view,
  control,
}: {
  view: PlanView;
  /** The switch that moves a Bot between the two groups; null where nobody may. */
  control?: (bot: PlanBot) => ReactNode;
}) {
  const { t } = useTranslation();
  const main = useMainBot();
  const mainName = main?.name ?? t("settings.mainBot.fallback");
  const now = view.bots.filter((bot) => bot.start === "now" || bot.here);
  const later = view.bots.filter((bot) => bot.start === "later" && !bot.here);
  const nameOf = (id: string) =>
    id === PLAN_MAIN ? mainName : (view.bots.find((bot) => bot.id === id)?.name ?? id);
  const runsOf = (id: string) => view.routines.filter((routine) => routine.bot === id);
  const mainRuns = runsOf(PLAN_MAIN);

  const member = (bot: PlanBot) => {
    const runs = runsOf(bot.id);
    return (
      <Member
        key={bot.id}
        id={bot.id}
        face={
          <BotFace
            botId={bot.id}
            hue={bot.hue}
            size={44}
            {...(bot.here ? {} : { look: { ...bot.look, color: null } })}
          />
        }
        name={bot.name}
        purpose={bot.purpose}
        when={bot.here || bot.start === "now" ? null : bot.when}
        tag={bot.here ? t("plan.team.here") : null}
        trailing={bot.here ? null : control?.(bot)}
      >
        {bot.keeps.length > 0 ? (
          <Fact name={t("plan.team.keeps")}>
            {bot.keeps.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </Fact>
        ) : null}
        {runs.length > 0 ? (
          <Fact name={t("plan.team.runs")}>
            <Runs routines={runs} />
          </Fact>
        ) : null}
        {bot.firstTask ? <Fact name={t("plan.team.first")}>{bot.firstTask}</Fact> : null}
        {bot.skills.length > 0 ? (
          <Fact name={t("plan.team.knows")}>{bot.skills.map(readableName).join(", ")}</Fact>
        ) : null}
        {bot.accounts.length > 0 ? (
          <Fact name={t("plan.team.needs")}>
            {bot.accounts.map((account) => (
              <p key={account.id}>
                {account.name}
                <span className="block text-footnote text-ink-2">{account.use}</span>
              </p>
            ))}
          </Fact>
        ) : null}
        {bot.reportsTo === PLAN_MAIN ? null : (
          <p className="text-footnote text-ink-2">
            {bot.reportsTo === PLAN_OWNER
              ? t("plan.team.withOwner")
              : t("plan.team.with", { bot: nameOf(bot.reportsTo) })}
          </p>
        )}
      </Member>
    );
  };

  return (
    <>
      <Section title={t("plan.team.now")} data-plan-team="now">
        <ul className="overflow-hidden card py-1">
          {main && (view.main.keeps.length > 0 || mainRuns.length > 0) ? (
            <Member
              id={PLAN_MAIN}
              face={<BotFace botId={main.id} size={44} />}
              name={main.name}
              purpose={t("bots.mainBot")}
              tag={t("plan.team.here")}
            >
              {view.main.keeps.length > 0 ? (
                <Fact name={t("plan.team.keeps")}>
                  {view.main.keeps.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </Fact>
              ) : null}
              {mainRuns.length > 0 ? (
                <Fact name={t("plan.team.runs")}>
                  <Runs routines={mainRuns} />
                </Fact>
              ) : null}
            </Member>
          ) : null}
          {now.map(member)}
        </ul>
      </Section>
      {later.length > 0 ? (
        <Section title={t("plan.team.later")} data-plan-team="later">
          <ul className="overflow-hidden card py-1">{later.map(member)}</ul>
          <p className="px-1 text-footnote text-pretty text-ink-2">
            {t("plan.team.laterNote", { bot: mainName })}
          </p>
        </Section>
      ) : null}
    </>
  );
}

function Goals({ view }: { view: PlanView }) {
  const { t } = useTranslation();
  const number = useGoalNumber();
  if (view.goals.length === 0) return null;
  return (
    <ListGroup title={t("plan.goals")}>
      {view.goals.map(({ id, title, target, unit }) => (
        <Row
          key={id}
          wrap
          title={title}
          subtitle={t("plan.target", { value: number(target), unit })}
        />
      ))}
    </ListGroup>
  );
}

/** What the Bots may do alone and what always comes to a person, with the limits on spending. */
function Rules({ view }: { view: PlanView }) {
  const { t } = useTranslation();
  const money = useMoney();
  const mainName = useMainBot()?.name ?? t("settings.mainBot.fallback");
  const { policy, budgets } = view;
  const nameOf = (id: string | null) =>
    !id || id === PLAN_MAIN ? mainName : (view.bots.find((bot) => bot.id === id)?.name ?? id);
  const rows = [
    policy.act ? { title: t("plan.rules.act"), line: policy.act } : null,
    policy.record ? { title: t("plan.rules.record"), line: policy.record } : null,
    policy.closedList.length > 0
      ? { title: t("plan.rules.ask"), line: policy.closedList.join(" · ") }
      : null,
    policy.spendLimitCents === null
      ? null
      : { title: t("plan.rules.limit", { amount: money(policy.spendLimitCents) }) },
    policy.holdSends === null
      ? null
      : { title: t(policy.holdSends ? "plan.rules.held" : "plan.rules.sent") },
    policy.advice === null
      ? null
      : {
          title: t("company.policy.advice.question"),
          line: t(`company.policy.advice.${policy.advice}Name`),
        },
    policy.reviewBot === null
      ? null
      : { title: t("plan.rules.reviews", { bot: nameOf(policy.reviewBot) }) },
    ...budgets.map(({ of, bot, limitCents }) => ({
      title:
        of === "company"
          ? t("plan.rules.budgetCompany")
          : of === "team"
            ? t("plan.rules.budgetTeam", { bot: nameOf(bot) })
            : nameOf(bot),
      line: t("plan.rules.month", { amount: money(limitCents) }),
    })),
  ].filter((row) => row !== null);
  if (rows.length === 0) return null;
  return (
    <ListGroup title={t("plan.rules.title")}>
      {rows.map(({ title, ...row }) => (
        <Row key={title} wrap title={title} subtitle={"line" in row ? row.line : undefined} />
      ))}
    </ListGroup>
  );
}

/** What else comes with the plan: the views, the group chats and the records it starts. */
function Brings({ view }: { view: PlanView }) {
  const { t } = useTranslation();
  const rows = [
    { title: t("botEditor.comes.views"), names: view.views.map(({ name }) => name) },
    { title: t("plan.brings.groups"), names: view.groups.map(({ name }) => name) },
    { title: t("plan.brings.records"), names: view.records.map(({ name }) => readableName(name)) },
  ].filter(({ names }) => names.length > 0);
  if (rows.length === 0) return null;
  return (
    <ListGroup title={t("plan.brings.title")}>
      {rows.map(({ title, names }) => (
        <Row key={title} wrap title={title} subtitle={names.join(", ")} />
      ))}
    </ListGroup>
  );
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

/** A part of the plan as a person reads it: what it is, then its own name. */
export function PartTitle({ part, name }: { part: string; name: string | null }) {
  const { t } = useTranslation();
  const owner = part.split(".")[0];
  const of = CHANGED_PARTS.find((each) => each === owner) ?? "other";
  const label = t(`plan.changes.part.${of}`);
  if (!name) return label;
  return (
    <>
      <span className="text-ink-2">{label} </span>
      {of === "skills" ? readableName(name) : name}
    </>
  );
}

/**
 * What the main Bot made different from the ready-made company, with its reasons, and which of the
 * template's examples it kept: an example nobody chose would reach customers as a promise.
 */
export function PlanChanges({ changes, bot }: { changes: readonly PlanChangeView[]; bot: string }) {
  const { t } = useTranslation();
  return (
    <ListGroup title={t("plan.changes.title", { bot })}>
      {changes.length === 0 ? <Row wrap title={t("plan.changes.none")} /> : null}
      {changes.map(({ part, kind, name, reason }) => (
        <Row
          key={`${part}:${kind}`}
          id={`plan-change-${part}`}
          wrap
          title={<PartTitle part={part} name={name} />}
          subtitle={reason ?? t("plan.changes.noReason")}
          detail={t(`plan.changes.${kind}`)}
        />
      ))}
    </ListGroup>
  );
}

/**
 * A plan's parts: the team in the wide column, then the goals, rules and what comes with them at
 * its side. `lead` stands over the team (what the main Bot changed).
 */
export function PlanParts({
  view,
  lead,
  control,
}: {
  view: PlanView;
  lead?: ReactNode;
  control?: (bot: PlanBot) => ReactNode;
}) {
  return (
    <div className="@container">
      <div className="grid items-start gap-5 @min-[52rem]:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          {lead}
          <Team view={view} {...(control ? { control } : {})} />
        </div>
        <div className="min-w-0 space-y-6">
          <Goals view={view} />
          <Rules view={view} />
          <Brings view={view} />
        </div>
      </div>
    </div>
  );
}

/** How many Bots start, how often routines run in a week and how many runs use the model. */
export function PlanFigures({ view, className }: { view: PlanView; className?: string }) {
  const { t } = useTranslation();
  const number = useGoalNumber();
  const { bots, runs, waking } = view.cost.start;
  const figures = [
    ["bots", bots],
    ["runs", runs],
    ["waking", waking],
  ] as const;
  return (
    <dl className={cn("grid grid-cols-3 gap-3", className)}>
      {figures.map(([id, value]) => (
        <div key={id} data-plan-figure={id} className="flex min-w-0 flex-col-reverse justify-end">
          <dt className="text-caption text-pretty text-ink-2 compact:text-footnote">
            {t(`plan.figures.${id}`)}
          </dt>
          <dd className="font-heading text-headline tabular-nums">{number(Math.round(value))}</dd>
        </div>
      ))}
    </dl>
  );
}
