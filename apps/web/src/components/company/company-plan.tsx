import type { PlanChangeView, PlanView } from "@novogent/api/schemas/plans";
import { PLAN_MAIN, PLAN_OWNER } from "@novogent/api/schemas/template-format";
import { readableName } from "@novogent/core";
import {
  planTeam,
  useGoalNumber,
  useGoalWords,
  usePlan,
  usePlanBrings,
  usePlanFigures,
  usePlanPart,
  usePlanRow as usePlanRowOf,
  usePlanRules,
  usePlanRun,
  type PlanBot,
  type PlanRoutine,
} from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { BotFace } from "@/components/bot-face";
import { Section } from "@/components/page";
import { useRosterWords } from "@/components/roster/words";
import { ListGroup, Row } from "@/components/settings/list";
import { useMainBot } from "@/lib/use-main-bot";

// The company's plan and a ready-made company draw the same parts: who works there, what each
// looks after, and the goals, rules and know-how that come with them.

export { usePlan };

const useMainName = () => {
  const { t } = useTranslation();
  return useMainBot()?.name ?? t("settings.mainBot.fallback");
};

/** The plan's row on the Company page: the plan where there is one, else what it starts from. */
export const usePlanRow = () => usePlanRowOf(useMainName(), useRosterWords().time);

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
  const when = usePlanRun();
  return routines.map((routine) => (
    <p key={routine.id}>
      {routine.name}
      <span className="block text-footnote text-ink-2">{when(routine)}</span>
    </p>
  ));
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
  const { t, i18n } = useTranslation();
  const main = useMainBot();
  const mainName = useMainName();
  const { now, later, nameOf, runsOf } = planTeam(view, mainName);
  const mainRuns = runsOf(PLAN_MAIN);

  const member = (bot: PlanBot) => {
    const runs = runsOf(bot.id);
    return (
      <Member
        key={bot.id}
        id={bot.id}
        face={
          <BotFace
            botId={bot.botId ?? bot.id}
            hue={bot.hue}
            size={44}
            {...(bot.botId ? {} : { look: { ...bot.look, color: null } })}
          />
        }
        name={bot.name}
        purpose={bot.purpose}
        when={bot.botId || bot.start === "now" ? null : bot.when}
        tag={bot.botId ? t("plan.team.here") : null}
        trailing={bot.botId ? null : control?.(bot)}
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
          <Fact name={t("plan.team.knows")}>
            {joinList(bot.skills.map(readableName), i18n.language)}
          </Fact>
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
  const words = useGoalWords();
  if (view.goals.length === 0) return null;
  return (
    <ListGroup title={t("plan.goals")}>
      {view.goals.map(({ id, title, target, unit, kind }) => (
        <Row
          key={id}
          wrap
          title={title}
          subtitle={
            kind
              ? words.good({ kind, target, unit, targetTo: null, dueDay: null })
              : t("plan.target", { value: number(target), unit })
          }
        />
      ))}
    </ListGroup>
  );
}

/** What the Bots may do alone and what always comes to a person, with the limits on spending. */
function Rules({ view }: { view: PlanView }) {
  const { t } = useTranslation();
  const rows = usePlanRules(view, useMainName());
  if (rows.length === 0) return null;
  return (
    <ListGroup title={t("plan.rules.title")}>
      {rows.map(({ title, line }) => (
        <Row key={title} wrap title={title} subtitle={line} />
      ))}
    </ListGroup>
  );
}

/** What else comes with the plan: the views, the group chats and the records it starts. */
function Brings({ view }: { view: PlanView }) {
  const { t } = useTranslation();
  const rows = usePlanBrings(view);
  if (rows.length === 0) return null;
  return (
    <ListGroup title={t("plan.brings.title")}>
      {rows.map(({ title, line }) => (
        <Row key={title} wrap title={title} subtitle={line} />
      ))}
    </ListGroup>
  );
}

/** A part of the plan as a person reads it: what it is, then its own name. */
export function PartTitle({ part, name }: { part: string; name: string | null }) {
  const { label, name: own } = usePlanPart()(part, name);
  if (!own) return label;
  return (
    <>
      <span className="text-ink-2">{label} </span>
      {own}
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
  const figures = usePlanFigures(view);
  return (
    <dl className={cn("grid grid-cols-3 gap-3", className)}>
      {figures.map(({ id, label, value }) => (
        <div key={id} data-plan-figure={id} className="flex min-w-0 flex-col-reverse justify-end">
          <dt className="text-caption text-pretty text-ink-2 compact:text-footnote">{label}</dt>
          <dd className="font-heading text-headline tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
