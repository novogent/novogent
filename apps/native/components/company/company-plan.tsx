import type { PlanChangeView, PlanView } from "@novogent/api/schemas/plans";
import { PLAN_MAIN, PLAN_OWNER } from "@novogent/api/schemas/template-format";
import { mainRosterRow, readableName } from "@novogent/core";
import {
  type PlanBot,
  type PlanLine,
  type PlanRoutine,
  planTeam,
  useGoalNumber,
  usePlanBrings,
  usePlanFigures,
  usePlanPart,
  usePlanRules,
  usePlanRun,
} from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Icon } from "@novogent/ui-native/components/icon";
import { Card, ListGroup, Row } from "@novogent/ui-native/components/list";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { ScopedTheme } from "uniwind";

import { BotFace } from "@/components/bot-face";
import { useShell } from "@/components/shell/shell-context";
import { useRoomy } from "@/lib/device";
import { go } from "@/lib/go";

// The company's plan and a ready-made company draw the same parts: who works there, what each
// looks after, and the goals, rules and know-how that come with them.

export { planStage, usePlan, usePlanRow } from "@novogent/core/queries";

/** The company's main Bot, none until the roster names it. */
export function useMainBot() {
  return mainRosterRow(useShell().roster.rows)?.bot;
}

/** What the plan calls the main Bot. */
export function useMainName(): string {
  const { t } = useTranslation();
  return useMainBot()?.name ?? t("settings.mainBot.fallback");
}

/** Opens the main Bot's chat, where the plan is talked over and changed. */
export function TalkButton({ bot }: { bot: string }) {
  const { t } = useTranslation();
  const main = useMainBot();
  if (!main) return null;
  return (
    <Button testID="talk-plan" onPress={() => go(`/bots/${main.id}`)}>
      {t("plan.talk", { bot })}
    </Button>
  );
}

/** The ink plate at the head of a plan or a ready-made company. */
export function PlanPlate({ testID, children }: { testID?: string; children: ReactNode }) {
  return (
    <ScopedTheme theme="dark">
      <View testID={testID} className="gap-5 rounded-3xl bg-plate p-5">
        {children}
      </View>
    </ScopedTheme>
  );
}

/** A fact about a Bot: what it is, then its lines, each with what stands under it. */
function Fact({ name, lines }: { name: string; lines: readonly PlanLine[] }) {
  if (lines.length === 0) return null;
  return (
    <View className="gap-1">
      <Text size="footnote" tone="ink-2">
        {name}
      </Text>
      {lines.map(({ title, line }) => (
        <View key={title}>
          <Text size="subhead">{title}</Text>
          {line ? (
            <Text size="footnote" tone="ink-2">
              {line}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const plain = (lines: readonly string[]): PlanLine[] => lines.map((title) => ({ title }));

/** A Bot's routines, each with when it runs. */
function Runs({ routines }: { routines: readonly PlanRoutine[] }) {
  const { t } = useTranslation();
  const when = usePlanRun();
  return (
    <Fact
      name={t("plan.team.runs")}
      lines={routines.map((routine) => ({ title: routine.name, line: when(routine) }))}
    />
  );
}

/**
 * One of the team: its face, name and job, then on a press what it looks after, does on its own
 * and needs. `trailing` holds the switch that decides when it joins.
 */
function Member({
  id,
  face,
  name,
  purpose,
  when,
  tag,
  trailing,
  children,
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
  return (
    <View testID={`plan-bot-${id}`}>
      <View className="flex-row items-center gap-2 pe-3.5">
        <View className="flex-1">
          <Pressable
            accessibilityState={{ expanded: open }}
            accessibilityLabel={[name, tag, purpose, when].filter(Boolean).join(", ")}
            onPress={() => setOpen(!open)}
            className="min-h-17 flex-row items-center gap-3 px-4 py-3"
          >
            {face}
            <View className="flex-1">
              <View className="flex-row flex-wrap items-center gap-x-2">
                <Text size="title" className="shrink">
                  {name}
                </Text>
                {tag ? (
                  <View className="rounded-full bg-fill-1 px-2 py-0.5">
                    <Text size="caption" tone="ink-2">
                      {tag}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text size="footnote" tone="ink-2">
                {purpose}
              </Text>
              {when ? (
                <Text size="subhead" className="mt-1">
                  {when}
                </Text>
              ) : null}
            </View>
            <Icon icon={open ? ChevronUp : ChevronDown} tone="ink-3" />
          </Pressable>
        </View>
        {trailing}
      </View>
      {open ? <View className="gap-3.5 px-4 pt-1 pb-4">{children}</View> : null}
    </View>
  );
}

/** The plan's team: who starts, the main Bot first, then who joins later and on what. */
function Team({ view, control }: { view: PlanView; control?: (bot: PlanBot) => ReactNode }) {
  const { t, i18n } = useTranslation();
  const main = useMainBot();
  const mainName = useMainName();
  const { now, later, nameOf, runsOf } = planTeam(view, mainName);
  const mainRuns = runsOf(PLAN_MAIN);

  const member = (bot: PlanBot) => (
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
      <Fact name={t("plan.team.keeps")} lines={plain(bot.keeps)} />
      <Runs routines={runsOf(bot.id)} />
      <Fact name={t("plan.team.first")} lines={bot.firstTask ? plain([bot.firstTask]) : []} />
      <Fact
        name={t("plan.team.knows")}
        lines={
          bot.skills.length > 0
            ? plain([joinList(bot.skills.map(readableName), i18n.language)])
            : []
        }
      />
      <Fact
        name={t("plan.team.needs")}
        lines={bot.accounts.map(({ name, use }) => ({ title: name, line: use }))}
      />
      {bot.reportsTo === PLAN_MAIN ? null : (
        <Text size="footnote" tone="ink-2">
          {bot.reportsTo === PLAN_OWNER
            ? t("plan.team.withOwner")
            : t("plan.team.with", { bot: nameOf(bot.reportsTo) })}
        </Text>
      )}
    </Member>
  );

  return (
    <>
      <ListGroup title={t("plan.team.now")}>
        {main && (view.main.keeps.length > 0 || mainRuns.length > 0) ? (
          <Member
            id={PLAN_MAIN}
            face={<BotFace botId={main.id} size={44} />}
            name={main.name}
            purpose={t("bots.mainBot")}
            tag={t("plan.team.here")}
          >
            <Fact name={t("plan.team.keeps")} lines={plain(view.main.keeps)} />
            <Runs routines={mainRuns} />
          </Member>
        ) : null}
        {now.map(member)}
      </ListGroup>
      {later.length > 0 ? (
        <ListGroup
          title={t("plan.team.later")}
          footer={t("plan.team.laterNote", { bot: mainName })}
        >
          {later.map(member)}
        </ListGroup>
      ) : null}
    </>
  );
}

function Lines({ title, lines }: { title: string; lines: readonly PlanLine[] }) {
  if (lines.length === 0) return null;
  return (
    <ListGroup title={title}>
      {lines.map(({ title: name, line }) => (
        <Row key={name} title={name} subtitle={line} />
      ))}
    </ListGroup>
  );
}

/** A part of the plan as a person reads it, in one line: what it is, then its own name. */
export function usePartTitle(): (part: string, name: string | null) => string {
  const partOf = usePlanPart();
  return (part, name) => {
    const { label, name: own } = partOf(part, name);
    return own ? `${label} ${own}` : label;
  };
}

/**
 * What the main Bot made different from the ready-made company, with its reasons, and which of the
 * template's examples it kept: an example nobody chose would reach customers as a promise.
 */
export function PlanChanges({ changes, bot }: { changes: readonly PlanChangeView[]; bot: string }) {
  const { t } = useTranslation();
  const partTitle = usePartTitle();
  return (
    <ListGroup title={t("plan.changes.title", { bot })}>
      {changes.length === 0 ? <Row title={t("plan.changes.none")} /> : null}
      {changes.map(({ part, kind, name, reason }) => (
        <Row
          key={`${part}:${kind}`}
          testID={`plan-change-${part}`}
          title={partTitle(part, name)}
          subtitle={reason ?? t("plan.changes.noReason")}
          detail={t(`plan.changes.${kind}`)}
        />
      ))}
    </ListGroup>
  );
}

/**
 * A plan's parts: the team, then the goals, rules and what comes with them, beside it where the
 * screen has room. `lead` stands over the team (what the main Bot changed) and `control` draws the
 * switch that moves a Bot between who starts and who joins later.
 */
export function PlanParts({
  view,
  lead,
  control,
  beside = true,
}: {
  view: PlanView;
  lead?: ReactNode;
  control?: (bot: PlanBot) => ReactNode;
  /** False where a list already stands beside the plan. */
  beside?: boolean;
}) {
  const { t } = useTranslation();
  const number = useGoalNumber();
  const split = useRoomy() && beside;
  const rules = usePlanRules(view, useMainName());
  const brings = usePlanBrings(view);
  const goals = view.goals.map(({ title, target, unit }) => ({
    title,
    line: t("plan.target", { value: number(target), unit }),
  }));
  return (
    <View className={split ? "flex-row items-start gap-5" : "gap-5"}>
      <View className={`gap-5 ${split ? "flex-1" : ""}`}>
        {lead}
        <Team view={view} control={control} />
      </View>
      <View className={`gap-5 ${split ? "w-80" : ""}`}>
        <Lines title={t("plan.goals")} lines={goals} />
        <Lines title={t("plan.rules.title")} lines={rules} />
        <Lines title={t("plan.brings.title")} lines={brings} />
      </View>
    </View>
  );
}

/** How many Bots start, how often routines run in a week and how many runs use the model. */
export function PlanFigures({ view }: { view: PlanView }) {
  const { t } = useTranslation();
  const figures = usePlanFigures(view);
  return (
    <View className="gap-2">
      <View className="flex-row flex-wrap gap-3">
        {figures.map(({ id, label, value }) => (
          <View key={id} testID={`plan-figure-${id}`} accessible className="min-w-20 flex-1">
            <Text size="headline" className="tabular-nums">
              {value}
            </Text>
            <Text size="footnote" tone="ink-2">
              {label}
            </Text>
          </View>
        ))}
      </View>
      <Text size="footnote" tone="ink-2">
        {t("plan.figuresNote")}
      </Text>
    </View>
  );
}

/** A plan's steps on a white card. */
export function PlanCard({ children }: { children: ReactNode }) {
  return <Card className="px-4">{children}</Card>;
}
