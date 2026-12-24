import type { BudgetMonth, BudgetState } from "@novogent/api/schemas/budget";
import { type BudgetStanding, COMPANY_SCOPE } from "@novogent/core";
import {
  type BotBudgetLine,
  type TeamBudgetLine,
  useApi,
  useBudgetLines,
  useBudgetNotes,
  useBudgetStatus,
  useCompanyMonth,
  useDailySpend,
  useServerDaysNote,
  NAMELESS_BOT,
  type GoneBudgetLine,
} from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Page } from "@novogent/ui-native/components/page";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { EmptyState, Loaded } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { useQuery } from "@tanstack/react-query";
import { Bot, Building2, ChartColumn } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import {
  BudgetEditor,
  BudgetMeter,
  BudgetSheet,
  type BudgetSubject,
  NoBudgetMeter,
  ResumeButton,
  SpendBars,
  SpendPlate,
  SpendRing,
  useMoney,
  useMonthName,
} from "@/components/company/budget";
import { PauseAllButton, PausedNotice } from "@/components/company/pause";
import { UnpricedUse } from "@/components/company/plan-use";
import { useBotNames } from "@/components/company/rule-change";
import { PersonMark } from "@/components/marks";
import { useShell } from "@/components/shell/shell-context";
import { useRoomy } from "@/lib/device";
import { back, go } from "@/lib/go";

/** Whose budget is open: the company's, a Bot's by id or a team's by its lead. */
type Chosen = "company" | `bot:${string}` | `team:${string}`;

/** The month the page shows: this one so far, or the month before, closed. */
type Period = "now" | "last";

const teamRowId = (lead: string) => `budget-team-${lead.replace(":", "-")}`;

/**
 * The company's money (ADR-024): this month's spend per Bot from Hermes's own accounting against
 * the company budget, each team's from the organization chart and each Bot's, and the Bots a
 * budget stopped. Everyone reads it; the superadmin sets budgets and lets a stopped Bot work
 * again. A budget opens in a sheet; an iPad adds the day-by-day spend and, with the room, the open
 * budget's editor beside the list.
 */
export default function BudgetRoute() {
  const { t } = useTranslation();
  const { wide } = useShell();
  const roomy = useRoomy();
  const { orpc } = useApi();
  const state = useQuery({ ...orpc.budget.state.queryOptions(), meta: { ownErrorState: true } });
  const [period, setPeriod] = useState<Period>("now");
  const openUsage = () => go("/company/usage");
  return (
    <Page
      title={t("company.budget.title")}
      intro={t("company.budget.intro")}
      onBack={() => back("/company")}
      full={roomy}
      actions={
        <>
          <PauseAllButton wide={wide} />
          {wide ? (
            <Button testID="budget-usage" icon={ChartColumn} onPress={openUsage}>
              {t("company.usage.link")}
            </Button>
          ) : (
            <IconButton
              testID="budget-usage"
              icon={ChartColumn}
              variant="raised"
              label={t("company.usage.link")}
              onPress={openUsage}
            />
          )}
        </>
      }
    >
      <Loaded query={state} failed={t("company.budget.loadError")} rows={4}>
        {(data) => (
          <>
            <PausedNotice />
            {period === "now" ? <BudgetNotes state={data} /> : null}
            <Segmented<Period>
              legend={t("company.budget.period")}
              value={period}
              onChange={setPeriod}
              look="view"
              surface="ground"
              options={[
                { value: "now", label: t("company.budget.thisMonth") },
                { value: "last", label: t("company.budget.lastMonth") },
              ]}
            />
            {period === "now" ? (
              <OpenMonth state={data} />
            ) : data.previous ? (
              <ClosedMonth month={data.previous} />
            ) : (
              <EmptyState
                title={t("company.budget.notRecordedTitle")}
                body={t("company.budget.notRecorded")}
              />
            )}
          </>
        )}
      </Loaded>
    </Page>
  );
}

/** How far a stop or a resume has reached, over this month's budgets. */
function BudgetNotes({ state }: { state: BudgetState }) {
  const { authority, missing, notes } = useBudgetNotes(state, useBotNames());
  const lines = [authority, missing, ...notes.map(({ text }) => text)].filter(
    (line) => line !== null,
  );
  if (lines.length === 0) return null;
  return (
    <View testID="budget-notes" accessibilityLiveRegion="polite" className="gap-2 px-1">
      {lines.map((line) => (
        <Text key={line} size="footnote" tone="ink-2">
          {line}
        </Text>
      ))}
    </View>
  );
}

const useLines = (state: BudgetMonth) => useBudgetLines(state, useShell().roster.rows);

/** The Bots deleted this month, as one line to read only. */
function GoneRow({ gone }: { gone: GoneBudgetLine }) {
  const { t } = useTranslation();
  const money = useMoney();
  return (
    <View testID="budget-gone" className="min-h-15 flex-row items-center gap-3 px-4 py-2.5">
      <View className="size-9 items-center justify-center rounded-full bg-fill-1">
        <Icon icon={Bot} size={16} tone="ink-3" />
      </View>
      <View className="flex-1">
        <Text size="title" tone="ink-2">
          {t("company.budget.gone")}
        </Text>
        <Text size="footnote" tone="ink-3">
          {t("company.budget.teamBots", { count: gone.count })}
        </Text>
      </View>
      <Text size="subhead" className="font-heading tabular-nums">
        {money(gone.spentCents)}
      </Text>
    </View>
  );
}

/** The subject an editor opens for a choice, with the mark its panel leads with. */
function useSubject(lines: { bots: BotBudgetLine[]; teams: TeamBudgetLine[] }) {
  const { t } = useTranslation();
  return (chosen: Chosen): BudgetSubject => {
    if (chosen.startsWith("bot:")) {
      const id = chosen.slice(4);
      const line = lines.bots.find((each) => each.id === id);
      return {
        scope: { botId: id, team: null },
        name: line?.name ?? NAMELESS_BOT,
        mark: line ? <Face line={line} size={44} /> : null,
      };
    }
    if (chosen.startsWith("team:")) {
      const lead = chosen.slice(5);
      const team = lines.teams.find((each) => each.lead === lead);
      return {
        scope: { botId: null, team: lead },
        name: team?.name ?? lead,
        mark: team ? <TeamMark team={team} size={44} /> : null,
      };
    }
    return {
      scope: COMPANY_SCOPE,
      name: t("company.budget.company"),
      mark: (
        <View className="size-11 items-center justify-center rounded-full bg-fill-1">
          <Icon icon={Building2} size={20} tone="ink-2" />
        </View>
      ),
    };
  };
}

function Face({ line, size }: { line: BotBudgetLine; size: number }) {
  return <BotFace botId={line.id} hue={hueForBot(line.bot)} size={size} />;
}

/** A team's mark: its lead's face when the lead is a Bot, else the person's picture or initial. */
function TeamMark({ team, size }: { team: TeamBudgetLine; size: number }) {
  if (!team.leadBot) return <PersonMark name={team.name} picture={team.picture} size={size} />;
  const { id, bot } = team.leadBot;
  return <BotFace botId={id} hue={bot ? hueForBot(bot) : undefined} size={size} />;
}

/**
 * The company's card: what the month has cost against the company budget, what is left and where
 * the month ends at this pace, with the share spent around its percent. A closed month says
 * whether the limit was reached and how many Bots a budget stopped in it.
 */
function CompanyCard({
  state,
  closed = false,
  onEdit,
}: {
  state: BudgetMonth & { canEdit?: boolean };
  closed?: boolean;
  onEdit?: () => void;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const month = useMonthName(state.month);
  const { standing, first, pace, metered } = useCompanyMonth(state, closed);
  const { rule } = standing;
  return (
    <SpendPlate
      testID="budget-company"
      className="flex-row flex-wrap items-center gap-3.5 py-4.5 ps-5 pe-4.5"
    >
      <View className="min-w-48 flex-1">
        <Text size="footnote" tone="ink-2">
          {month
            ? t(closed ? "company.budget.monthWhole" : "company.budget.month", { month })
            : t("company.budget.company")}
        </Text>
        <View className="mt-0.5 flex-row flex-wrap items-baseline gap-x-1.5">
          <Text size="figure" className="font-heading tabular-nums">
            {money(standing.spentCents)}
          </Text>
          {rule ? (
            <Text size="footnote" tone="ink-2" className="tabular-nums">
              {t("company.budget.ofLimit", { limit: money(rule.limitCents) })}
            </Text>
          ) : null}
        </View>
        {metered.map((line) => (
          <Text key={line} size="footnote" tone="ink-2" className="tabular-nums">
            {line}
          </Text>
        ))}
        {first ? (
          <Text size="footnote" className="mt-2 tabular-nums">
            {first}
          </Text>
        ) : null}
        {pace ? (
          <Text size="footnote" tone="ink-2" className="tabular-nums">
            {pace}
          </Text>
        ) : null}
        {!closed && state.canEdit && onEdit ? (
          <View className="mt-3 items-start">
            <Button
              testID="edit-company-budget"
              size="sm"
              accessibilityLabel={`${t(rule ? "company.budget.change" : "company.budget.set")} ${t("company.budget.company")}`}
              onPress={onEdit}
            >
              {t(rule ? "company.budget.change" : "company.budget.set")}
            </Button>
          </View>
        ) : null}
      </View>
      {rule && standing.share !== null ? (
        <SpendRing
          share={standing.share}
          warnPercent={rule.warnPercent}
          size="lg"
          caption={t("company.budget.ofTheLimit")}
        />
      ) : null}
    </SpendPlate>
  );
}

/** A white card of budgets with what its figures are at the head's end. */
function BudgetList({
  title,
  footer,
  children,
}: {
  title: string;
  footer: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <View className="gap-1.5">
      <View className="overflow-hidden rounded-3xl bg-elevated pt-3.5 pb-1 shadow-card">
        <View className="flex-row flex-wrap items-baseline justify-between gap-x-3 px-4 pb-1">
          <Text size="title" accessibilityRole="header">
            {title}
          </Text>
          <Text size="caption" tone="ink-3">
            {t("company.budget.botsCaption")}
          </Text>
        </View>
        {children}
      </View>
      <Text size="footnote" tone="ink-2" className="px-1">
        {footer}
      </Text>
    </View>
  );
}

const DOT = { danger: "bg-danger", warning: "bg-warning", quiet: "bg-ink-3" } as const;

interface Said {
  tone: keyof typeof DOT;
  text: string;
}

/**
 * One budget in the list: who, the spend against the limit with its meter, and what stopped or
 * warned them. `onOpen` opens its editor, and `current` marks the one open beside the list.
 */
function BudgetRow({
  testID,
  mark,
  name,
  role,
  standing,
  said,
  extra,
  first,
  current = false,
  onOpen,
}: {
  testID: string;
  mark: ReactNode;
  name: string;
  role?: string | null;
  standing: BudgetStanding;
  said: Said | null;
  extra?: ReactNode;
  first: boolean;
  current?: boolean;
  onOpen?: () => void;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const spent = money(standing.spentCents);
  const limit = t("company.budget.ofLimit", {
    limit: standing.rule ? money(standing.rule.limitCents) : t("company.budget.none"),
  });
  const body = (
    <>
      {mark}
      <View className="flex-1 gap-1.5">
        <View className="flex-row flex-wrap items-baseline gap-x-2">
          <Text size="title" className="shrink grow">
            {name}
          </Text>
          <Text size="footnote" tone="ink-3" className="tabular-nums">
            <Text size="subhead" className="font-heading tabular-nums">
              {spent}
            </Text>
            {` ${limit}`}
          </Text>
        </View>
        {role ? (
          <Text size="footnote" tone="ink-2">
            {role}
          </Text>
        ) : null}
        {standing.rule && standing.share !== null ? (
          <BudgetMeter share={standing.share} warnPercent={standing.rule.warnPercent} />
        ) : (
          <NoBudgetMeter />
        )}
        {said ? (
          <View className="flex-row items-start gap-1.5">
            <View className={`mt-1.25 size-1.75 rounded-full ${DOT[said.tone]}`} />
            <Text
              size="footnote"
              tone={said.tone === "danger" ? "danger" : "ink-2"}
              strong={said.tone === "danger"}
              className="flex-1"
            >
              {said.text}
            </Text>
          </View>
        ) : null}
        {extra}
      </View>
    </>
  );
  const box = `min-h-15 flex-row items-center gap-3 px-4 py-2 ${current ? "bg-fill-1" : ""}`;
  return (
    <View>
      {first ? null : <View className="ms-16 me-4 h-px bg-line" />}
      {onOpen ? (
        <Pressable
          testID={testID}
          accessibilityLabel={[name, `${spent} ${limit}`, role, said?.text]
            .filter(Boolean)
            .join(", ")}
          accessibilityState={{ selected: current }}
          onPress={onOpen}
          className={box}
        >
          {body}
        </Pressable>
      ) : (
        <View testID={testID} className={box}>
          {body}
        </View>
      )}
    </View>
  );
}

const unpricedOf = (line: BotBudgetLine) =>
  line.spend && line.spend.unpriced.length > 0 ? <UnpricedUse spend={line.spend} /> : null;

/** This month: the company's card, the Bots' budgets and the teams', each opening its editor. */
function OpenMonth({ state }: { state: BudgetState }) {
  const { t, i18n } = useTranslation();
  const { wide } = useShell();
  const roomy = useRoomy();
  const lines = useLines(state);
  const status = useBudgetStatus(state);
  const subjectOf = useSubject(lines);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [open, setOpen] = useState(false);
  // Choosing again starts the panel's form over, as another budget does.
  const [round, setRound] = useState(0);
  const edit = (next: Chosen) => {
    setChosen(next);
    setRound((last) => last + 1);
    if (!roomy) setOpen(true);
  };
  const first: Chosen = lines.bots[0] ? `bot:${lines.bots[0].id}` : "company";
  const key = chosen ?? first;
  const subject = subjectOf(key);

  const lists = (
    <>
      <BudgetList title={t("company.budget.bots")} footer={t("company.budget.footer")}>
        {lines.bots.length === 0 ? (
          <Text size="footnote" tone="ink-2" className="px-4 py-3">
            {t("company.budget.noBots")}
          </Text>
        ) : null}
        {lines.bots.map((line, index) => (
          <View key={line.id}>
            <BudgetRow
              testID={`budget-bot-${line.id}`}
              mark={<Face line={line} size={36} />}
              name={line.name}
              role={wide ? line.title : null}
              standing={line.standing}
              said={status(line)}
              extra={unpricedOf(line)}
              first={index === 0}
              current={roomy && key === `bot:${line.id}`}
              onOpen={() => edit(`bot:${line.id}`)}
            />
            {line.spend?.stoppedBy && state.canEdit ? (
              <View className="items-start ps-16 pe-4 pb-2.5">
                <ResumeButton botId={line.id} name={line.name} />
              </View>
            ) : null}
          </View>
        ))}
        {lines.gone ? <GoneRow gone={lines.gone} /> : null}
      </BudgetList>
      {lines.teams.length > 0 ? (
        <BudgetList title={t("company.budget.teams")} footer={t("company.budget.teamsFooter")}>
          {lines.teams.map((team, index) => {
            const { level, rule } = team.standing;
            const near = level === "near" && rule;
            const count = t("company.budget.teamBots", { count: team.bots });
            return (
              <BudgetRow
                key={team.lead}
                testID={teamRowId(team.lead)}
                mark={<TeamMark team={team} size={36} />}
                name={t("company.budget.team", { name: team.name })}
                role={
                  wide && team.members.length > 0 ? joinList(team.members, i18n.language) : null
                }
                standing={team.standing}
                said={{
                  tone: near ? "warning" : "quiet",
                  text: [
                    team.bots === 0 ? t("company.budget.teamEmpty") : count,
                    near ? t("company.budget.near", { percent: near.warnPercent }) : null,
                  ]
                    .filter(Boolean)
                    .join(" · "),
                }}
                first={index === 0}
                current={roomy && key === `team:${team.lead}`}
                onOpen={() => edit(`team:${team.lead}`)}
              />
            );
          })}
        </BudgetList>
      ) : null}
    </>
  );

  if (roomy)
    return (
      <View className="flex-row items-start gap-4">
        <View className="flex-1 gap-4">
          <DailySpend state={state} />
          {lists}
        </View>
        <View className="w-88 gap-4">
          <CompanyCard state={state} onEdit={() => edit("company")} />
          <View className="rounded-3xl bg-elevated px-5 pt-4.5 pb-5 shadow-card">
            <BudgetEditor key={`${key}:${round}`} state={state} subject={subject} variant="panel" />
          </View>
        </View>
      </View>
    );
  return (
    <>
      <CompanyCard state={state} onEdit={() => edit("company")} />
      {wide ? <DailySpend state={state} /> : null}
      {lists}
      <BudgetSheet open={open} onOpenChange={setOpen} state={state} subject={subject} />
    </>
  );
}

/** What each day of the month has cost so far, against the company budget's daily share. */
function DailySpend({ state }: { state: BudgetState }) {
  const { t } = useTranslation();
  const serverDays = useServerDaysNote();
  const { days, pace, paceLine, top, ticks, line, label } = useDailySpend(state);
  return (
    <View testID="budget-daily" className="gap-4 rounded-3xl bg-elevated p-5 shadow-card">
      <View className="gap-0.5">
        <Text size="title" accessibilityRole="header">
          {t("company.budget.daily")}
        </Text>
        {[line, paceLine, serverDays].map((words) =>
          words ? (
            <Text key={words} size="footnote" tone="ink-2" className="tabular-nums">
              {words}
            </Text>
          ) : null,
        )}
      </View>
      <SpendBars days={days} top={top} pace={pace} ticks={ticks} height={128} label={label} />
    </View>
  );
}

/**
 * The month before, closed, to read only: the company's card and each Bot's spend in it against
 * the budget it had when the month ended.
 */
function ClosedMonth({ month }: { month: BudgetMonth }) {
  const { t } = useTranslation();
  const lines = useLines(month);
  const status = useBudgetStatus(month);
  const name = useMonthName(month.month) ?? month.month;
  // Only the Bots whose spend of that month was kept; a Bot made since had none.
  const bots = lines.bots.filter((line) => line.spend !== undefined);
  return (
    <View testID="budget-last" className="gap-4">
      <CompanyCard state={month} closed />
      <BudgetList
        title={t("company.budget.bots")}
        footer={t("company.budget.lastFooter", { month: name })}
      >
        {bots.map((line, index) => (
          <BudgetRow
            key={line.id}
            testID={`budget-last-${line.id}`}
            mark={<Face line={line} size={36} />}
            name={line.name}
            standing={line.standing}
            said={status(line)}
            extra={unpricedOf(line)}
            first={index === 0}
          />
        ))}
        {lines.gone ? <GoneRow gone={lines.gone} /> : null}
      </BudgetList>
    </View>
  );
}
