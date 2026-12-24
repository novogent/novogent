import type { Bot } from "@novogent/api/schemas/bots";
import type { GoalsState, GoalView, ProjectView, WorkItem } from "@novogent/api/schemas/goals";
import { goalTrend, type GoalTrend } from "@novogent/core";
import {
  goalOwners,
  goalShare,
  goalWork,
  useGoalForm,
  useGoalNumber,
  usePercent,
  useProjectForm,
  useReadings,
  useReadLine,
  useRemoveProject,
  useWorkLine,
  type WorkStatus,
  workStatus,
  workTally,
  useSayBot,
} from "@novogent/core/queries";
import { joinList, useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Icon } from "@novogent/ui-native/components/icon";
import { Card } from "@novogent/ui-native/components/list";
import { Pressable as Surface } from "@novogent/ui-native/components/pressable";
import { Menu } from "@novogent/ui-native/components/select";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Text } from "@novogent/ui-native/components/text";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Folder,
  type LucideIcon,
  Pencil,
  Plus,
  Target,
  Trash2,
} from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { I18nManager, Pressable, View } from "react-native";
import Svg, { Line, Path } from "react-native-svg";
import { useCSSVariable } from "uniwind";

import { BotFace } from "@/components/bot-face";
import { FaceRow } from "@/components/group/faces";
import { go } from "@/lib/go";

/** The dot before a card's status: green at work, amber when stuck, grey once over, a ring before. */
const STATUS_DOT: Record<WorkStatus, string> = {
  triage: "border-[1.5px] border-ink-3",
  todo: "border-[1.5px] border-ink-3",
  ready: "border-[1.5px] border-ink-3",
  scheduled: "border-[1.5px] border-ink-3",
  unknown: "border-[1.5px] border-ink-3",
  running: "bg-success",
  blocked: "bg-warning",
  done: "bg-ink-3",
  archived: "bg-ink-3",
};

const TREND_ICON: Record<GoalTrend, LucideIcon> = {
  up: ArrowUpRight,
  down: ArrowDownRight,
  same: ArrowRight,
};

/** The goal's three numbers: this week, last week and the target, each in its unit. */
export function GoalNumbers({ goal }: { goal: GoalView }) {
  const { t } = useTranslation();
  const number = useGoalNumber();
  const cells = [
    { label: t("company.goals.thisWeek"), value: goal.thisWeek?.value ?? null, strong: true },
    { label: t("company.goals.lastWeek"), value: goal.lastWeek?.value ?? null, strong: false },
    { label: t("company.goals.target"), value: goal.target, strong: false },
  ];
  return (
    <View className="flex-row flex-wrap gap-3 px-4 py-3">
      {cells.map((cell) => (
        <View key={cell.label} accessible className="min-w-20 flex-1">
          <Text size="footnote" tone="ink-2">
            {cell.label}
          </Text>
          <Text
            size={cell.strong ? "title" : "body"}
            tone={cell.value === null ? "ink-2" : "ink"}
            className="tabular-nums"
          >
            {cell.value === null
              ? t("company.goals.notRead")
              : `${number(cell.value)} ${goal.unit}`}
          </Text>
        </View>
      ))}
    </View>
  );
}

const botOf = (bots: Bot[], id: string | null) =>
  id === null ? undefined : bots.find((bot) => bot.id === id);

/** Up to four of a goal's Bots side by side, named for a screen reader. */
function Owners({ ids, bots }: { ids: string[]; bots: Bot[] }) {
  const { t, i18n } = useTranslation();
  const sayBot = useSayBot();
  if (ids.length === 0) return null;
  const names = joinList(
    ids.map((id) => sayBot(botOf(bots, id)?.name, id)),
    i18n.language,
  );
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t("company.goals.owners", { names })}
    >
      <FaceRow
        size={24}
        faces={ids.slice(0, 4).map((id) => {
          const bot = botOf(bots, id);
          return { id, hue: bot ? hueForBot(bot) : undefined };
        })}
      />
    </View>
  );
}

/** The lime bar of how far a goal has come; `label` names it for a screen reader. */
function Meter({
  share,
  label,
  tall = false,
}: {
  share: number | null;
  label?: string;
  tall?: boolean;
}) {
  const width = share === null ? 0 : Math.min(100, Math.max(0, share * 100));
  return (
    <View
      {...(label
        ? {
            accessible: true,
            accessibilityRole: "progressbar" as const,
            accessibilityLabel: label,
            accessibilityValue: { min: 0, max: 100, now: Math.round(width) },
          }
        : {})}
      className={`overflow-hidden rounded-full bg-line ${tall ? "h-2.5" : "h-1.5"}`}
    >
      <View className="h-full rounded-full bg-highlight" style={{ width: `${width}%` }} />
    </View>
  );
}

/** A card's status as a grey pill with its dot; with `count`, how many of the goal's cards stand there. */
function StatusPill({ status, count }: { status: WorkStatus; count?: number }) {
  const { t } = useTranslation();
  return (
    <View
      accessible
      className={`min-h-6 flex-row items-center gap-1.25 rounded-full px-2.25 ${
        count === undefined ? "bg-fill-1" : "bg-elevated"
      }`}
    >
      <View className={`size-1.75 rounded-full ${STATUS_DOT[status]}`} />
      <Text size="caption" strong>
        {t(`company.goals.status.${status}`)}
      </Text>
      {count === undefined ? null : (
        <Text size="caption" tone="ink-3" className="tabular-nums">
          {count}
        </Text>
      )}
    </View>
  );
}

/**
 * The company's goals as rows: each its name, how far it has come and how it moved, and how many of
 * its cards are stuck. A row opens its goal; beside the open goal `current` marks it.
 */
export function GoalList({
  goals,
  current,
  onOpen = (goal) => go(`/company/goals?goal=${encodeURIComponent(goal.id)}`),
}: {
  goals: GoalView[];
  current: string | null;
  onOpen?: (goal: GoalView) => void;
}) {
  return (
    <Card>
      {goals.map((goal, index) => (
        <View key={goal.id}>
          {index > 0 ? <View className="mx-4 h-px bg-line" /> : null}
          <GoalRow goal={goal} current={current === goal.id} onOpen={() => onOpen(goal)} />
        </View>
      ))}
    </Card>
  );
}

function GoalRow({
  goal,
  current,
  onOpen,
}: {
  goal: GoalView;
  current: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const number = useGoalNumber();
  const percent = usePercent();
  const share = goalShare(goal);
  const trend = goalTrend(goal);
  const stuck = goalWork(goal).filter((item) => item.status === "blocked").length;
  const value = goal.thisWeek?.value ?? null;
  const target = `${number(goal.target)} ${goal.unit}`;
  const line =
    value === null ? `${t("company.goals.notRead")} · ${target}` : `${number(value)} / ${target}`;
  const blocked = stuck > 0 ? t("company.goals.blockedCount", { count: stuck }) : null;
  return (
    <Pressable
      testID={`goal-${goal.id}`}
      accessibilityRole="button"
      accessibilityLabel={[
        goal.title,
        share === null ? null : percent(share),
        line,
        trend ? t(`company.goals.trend.${trend}`) : null,
        blocked,
      ]
        .filter(Boolean)
        .join(", ")}
      accessibilityState={{ selected: current }}
      onPress={onOpen}
      className={`flex-row items-center gap-2 px-4 py-3.5 active:bg-fill-2 ${current ? "bg-fill-1" : ""}`}
    >
      <View className="flex-1 gap-2">
        <View className="flex-row items-baseline gap-2.5">
          <Text size="subhead" strong className="flex-1">
            {goal.title}
          </Text>
          {share === null ? null : (
            <Text size="body" strong className="tabular-nums">
              {percent(share)}
            </Text>
          )}
        </View>
        <Meter share={share} />
        <View className="flex-row flex-wrap items-center gap-1.5">
          {trend ? <Icon icon={TREND_ICON[trend]} size={14} tone="ink-2" /> : null}
          <Text size="caption" tone="ink-3" className="flex-1 tabular-nums">
            {line}
          </Text>
          {blocked ? (
            <View className="flex-row items-center gap-1.25">
              <View className="size-1.75 rounded-full bg-warning" />
              <Text size="caption" tone="ink-2">
                {blocked}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      <Icon icon={I18nManager.isRTL ? ChevronLeft : ChevronRight} size={16} tone="ink-3" />
    </Pressable>
  );
}

interface GoalDetailProps {
  goal: GoalView;
  state: GoalsState;
  bots: Bot[];
  /** Heads the figures with the goal's name and Edit, where no page title names it. */
  named: boolean;
  onEdit: () => void;
  onProject: (project: { id: string; title: string } | null) => void;
}

/**
 * One goal open: how far it has come against its target with the week's change and its recent
 * readings, then its projects with the cards Bots handed each other for them, the cards for the
 * goal itself and adding a project. Every person edits goals.
 */
export function GoalDetail({ goal, state, bots, named, onEdit, onProject }: GoalDetailProps) {
  const { pending, remove } = useRemoveProject();
  return (
    <View testID="goal-detail" className="gap-6">
      <Figures goal={goal} bots={bots} named={named} onEdit={onEdit} />
      <Plan
        goal={goal}
        state={state}
        bots={bots}
        onProject={onProject}
        removing={pending}
        onRemove={remove}
      />
    </View>
  );
}

/** The goal's card of figures: this week's value against the target, its share, change and readings. */
function Figures({
  goal,
  bots,
  named,
  onEdit,
}: {
  goal: GoalView;
  bots: Bot[];
  named: boolean;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const number = useGoalNumber();
  const percent = usePercent();
  const readLine = useReadLine();
  const share = goalShare(goal);
  const value = goal.thisWeek?.value ?? null;
  return (
    <Card className="gap-4 px-4.5 py-4">
      {named ? (
        <View className="gap-1">
          <View className="flex-row flex-wrap items-center gap-3">
            <Text size="headline" accessibilityRole="header" className="flex-1">
              {goal.title}
            </Text>
            <Owners ids={goalOwners(goal)} bots={bots} />
            <Button testID="edit-goal" size="sm" icon={Pencil} onPress={onEdit}>
              {t("company.goals.edit")}
            </Button>
          </View>
          <Text size="footnote" tone="ink-3">
            {readLine(goal, bots)}
          </Text>
        </View>
      ) : null}
      <View className="gap-3">
        <View className="flex-row flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <View accessible className="shrink">
            <Text size="caption" tone="ink-3">
              {t("company.goals.thisWeek")}
            </Text>
            <Text
              testID="goal-value"
              size={value === null ? "title" : "large"}
              tone={value === null ? "ink-3" : "ink"}
              className="tabular-nums"
            >
              {value === null ? t("company.goals.notRead") : number(value)}
              {value === null ? null : <Text size="body" tone="ink-3">{` ${goal.unit}`}</Text>}
            </Text>
          </View>
          <View accessible className="items-end">
            <Text size="caption" tone="ink-3">
              {t("company.goals.target")}
            </Text>
            <Text size="title" tone="ink-2" className="tabular-nums">
              {`${number(goal.target)} ${goal.unit}`}
            </Text>
          </View>
        </View>
        <Meter
          tall
          share={share}
          label={
            share === null
              ? undefined
              : t("company.goals.meter", { goal: goal.title, percent: percent(share) })
          }
        />
        <View className="flex-row flex-wrap items-center gap-x-3 gap-y-2">
          {share === null ? null : (
            <Text size="footnote" tone="ink-2" className="tabular-nums">
              <Text strong>{percent(share)}</Text>
              {` ${t("company.goals.reached")}`}
            </Text>
          )}
          <Change goal={goal} />
        </View>
      </View>
      <Readings goal={goal} />
    </Card>
  );
}

/** How the value moved since last week, as a pill beside last week's value. */
function Change({ goal }: { goal: GoalView }) {
  const { t } = useTranslation();
  const number = useGoalNumber();
  const trend = goalTrend(goal);
  if (!trend || !goal.thisWeek || !goal.lastWeek) return null;
  const moved = t(`company.goals.change.${trend}`, {
    value: number(Math.abs(goal.thisWeek.value - goal.lastWeek.value)),
  });
  const last = t("company.goals.lastWeekValue", { value: number(goal.lastWeek.value) });
  return (
    <View
      accessible
      accessibilityLabel={`${t("company.goals.changeLabel")} ${moved}, ${last}`}
      className="shrink flex-row flex-wrap items-center gap-2"
    >
      <View className="min-h-6 flex-row items-center gap-0.75 rounded-full bg-fill-1 ps-1.75 pe-2.25">
        <Icon icon={TREND_ICON[trend]} size={14} tone="ink-2" />
        <Text size="caption" strong className="tabular-nums">
          {moved}
        </Text>
      </View>
      <Text size="footnote" tone="ink-3" className="shrink">
        {last}
      </Text>
    </View>
  );
}

const CHART_HEIGHT = 96;

/** The goal's recent readings as a line under the target's dashed line, when there are two or more. */
function Readings({ goal }: { goal: GoalView }) {
  const { t } = useTranslation();
  const readings = useReadings(goal);
  const [ink, quiet, fill] = useCSSVariable(["--color-ink", "--color-ink-3", "--color-fill-1"]).map(
    String,
  );
  if (!readings) return null;
  const { shape } = readings;
  return (
    <View className="gap-2.5 border-t border-line pt-4">
      <View className="flex-row flex-wrap items-baseline justify-between gap-x-2">
        <Text size="caption" tone="ink-2" strong>
          {t("company.goals.readings")}
        </Text>
        <Text size="caption" tone="ink-3">
          {t("company.goals.readingCount", { count: readings.count })}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={readings.label}
        style={{ height: CHART_HEIGHT, direction: "ltr" }}
      >
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Path d={shape.area} fill={fill} />
          <Line
            x1={0}
            x2={100}
            y1={shape.target}
            y2={shape.target}
            vectorEffect="non-scaling-stroke"
            strokeDasharray="3 4"
            stroke={quiet}
          />
          <Path
            d={shape.line}
            fill="none"
            vectorEffect="non-scaling-stroke"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            stroke={ink}
          />
        </Svg>
        <View
          className="absolute size-2.5 rounded-full border-2 border-elevated bg-ink"
          style={{
            start: `${shape.last.x}%`,
            top: `${shape.last.y}%`,
            transform: [{ translateX: -5 }, { translateY: -5 }],
          }}
        />
      </View>
      <View style={{ direction: "ltr" }} className="flex-row justify-between gap-3">
        <Text size="caption" tone="ink-3">
          {readings.from}
        </Text>
        <Text size="caption" tone="ink-3">
          {readings.to}
        </Text>
      </View>
    </View>
  );
}

/** A project's "…": rename it, or remove it (the change log undoes that). */
function ProjectMenu({
  project,
  removing,
  onRename,
  onRemove,
}: {
  project: ProjectView;
  removing: boolean;
  onRename: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton
        testID={`project-menu-${project.id}`}
        icon={Ellipsis}
        label={t("company.goals.projectMenu", { project: project.title })}
        onPress={() => setOpen(true)}
      />
      <Menu
        open={open}
        onClose={() => setOpen(false)}
        title={project.title}
        actions={[
          { label: t("company.goals.rename"), icon: Pencil, onPress: onRename },
          {
            label: t("company.goals.remove"),
            icon: Trash2,
            danger: true,
            disabled: removing,
            onPress: onRemove,
          },
        ]}
      />
    </>
  );
}

/**
 * The work toward a goal: its projects as cards of the cards Bots handed each other for them, the
 * cards for the goal itself, and a row that adds a project. A tally counts the goal's cards by
 * where they stand on the board.
 */
function Plan({
  goal,
  state,
  bots,
  onProject,
  removing,
  onRemove,
}: {
  goal: GoalView;
  state: GoalsState;
  bots: Bot[];
  onProject: (project: { id: string; title: string } | null) => void;
  removing: boolean;
  onRemove: (id: string) => void;
}) {
  const { t } = useTranslation();
  const work = goalWork(goal);
  const tally = state.boardRead ? workTally(work) : [];
  return (
    <View className="gap-2.5">
      <View className="gap-2 px-1">
        <View className="flex-row flex-wrap items-baseline gap-x-2">
          <Text size="title" accessibilityRole="header">
            {t("company.goals.projects")}
          </Text>
          <Text size="footnote" tone="ink-3">
            {[
              t("company.goals.projectCount", { count: goal.projects.length }),
              t("company.goals.tasks", { count: work.length }),
            ].join(" · ")}
          </Text>
        </View>
        {tally.length > 0 ? (
          <View className="flex-row flex-wrap gap-1.5">
            {tally.map((each) => (
              <StatusPill key={each.status} status={each.status} count={each.count} />
            ))}
          </View>
        ) : null}
      </View>
      {goal.projects.length === 0 ? (
        <Text size="footnote" tone="ink-2" className="px-1">
          {t("company.goals.noProjects")}
        </Text>
      ) : null}
      {goal.projects.map((project) => (
        <WorkGroup
          key={project.id}
          id={`project-${project.id}`}
          icon={Folder}
          title={project.title}
          work={project.work}
          bots={bots}
          boardRead={state.boardRead}
          menu={
            <ProjectMenu
              project={project}
              removing={removing}
              onRename={() => onProject({ id: project.id, title: project.title })}
              onRemove={() => onRemove(project.id)}
            />
          }
        />
      ))}
      {goal.work.length > 0 ? (
        <WorkGroup
          id="goal-work"
          icon={Target}
          title={t("company.goals.goalWork")}
          work={goal.work}
          bots={bots}
          boardRead={state.boardRead}
        />
      ) : null}
      <Surface
        testID="add-project"
        accessibilityLabel={t("company.goals.addProject")}
        accessibilityHint={t("company.goals.projectHint")}
        onPress={() => onProject(null)}
        className="min-h-15 flex-row items-center gap-3 rounded-3xl border-[1.5px] border-line-strong py-2.5 ps-3 pe-4.5"
      >
        <View className="size-9 items-center justify-center rounded-full bg-elevated">
          <Icon icon={Plus} />
        </View>
        <View className="flex-1">
          <Text size="subhead" strong>
            {t("company.goals.addProject")}
          </Text>
          <Text size="caption" tone="ink-2">
            {t("company.goals.projectHint")}
          </Text>
        </View>
      </Surface>
    </View>
  );
}

/** A card of handed-over work under its heading: a project's, or the goal's own. */
function WorkGroup({
  id,
  icon,
  title,
  work,
  bots,
  boardRead,
  menu,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  work: WorkItem[];
  bots: Bot[];
  boardRead: boolean;
  menu?: ReactNode;
}) {
  const workLine = useWorkLine();
  return (
    <View testID={id}>
      <Card>
        <View
          className={`min-h-15 flex-row items-center gap-3 py-2 ps-3.5 ${menu ? "pe-1" : "pe-4"}`}
        >
          <View className="size-9 items-center justify-center rounded-full bg-fill-1">
            <Icon icon={icon} />
          </View>
          <View className="flex-1">
            <Text size="subhead" strong accessibilityRole="header">
              {title}
            </Text>
            <Text size="caption" tone="ink-3">
              {workLine(work)}
            </Text>
          </View>
          {menu}
        </View>
        {work.map((item) => (
          <View key={item.cardId}>
            <View className="mx-4 h-px bg-line" />
            <WorkRow item={item} bots={bots} boardRead={boardRead} />
          </View>
        ))}
      </Card>
    </View>
  );
}

/** One card handed over for the goal: what it is, whose it is, and where it stands on the board. */
function WorkRow({ item, bots, boardRead }: { item: WorkItem; bots: Bot[]; boardRead: boolean }) {
  const { t } = useTranslation();
  const bot = botOf(bots, item.assignee);
  const to = bot?.name ?? item.assignee;
  const from = botOf(bots, item.assignedBy)?.name ?? item.assignedBy;
  return (
    <View
      testID={`work-${item.cardId}`}
      className="min-h-14 flex-row items-center gap-2.5 px-4 py-2"
    >
      <BotFace botId={item.assignee} size={26} hue={bot ? hueForBot(bot) : undefined} />
      <View accessible className="flex-1">
        <Text size="subhead">{item.title}</Text>
        <Text size="caption" tone="ink-3">
          {from ? t("company.goals.handedBy", { to, from }) : to}
        </Text>
      </View>
      {boardRead ? <StatusPill status={workStatus(item)} /> : null}
    </View>
  );
}

/**
 * Sets a new goal or changes one: its name, the number to reach in its unit, and the working-folder
 * file its value is read from. Archiving keeps its values and work, and the change log undoes it.
 */
export function GoalSheet({
  open,
  onOpenChange,
  goal,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: GoalView | null;
  /** Called with the saved goal's id, so a new goal can open. */
  onSaved?: (id: string) => void;
}) {
  const { t } = useTranslation();
  const form = useGoalForm({ goal, onDone: () => onOpenChange(false), onSaved });
  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={goal ? t("company.goals.sheet.editTitle") : t("company.goals.sheet.newTitle")}
      footer={
        <View className="gap-2">
          <Button
            testID="save-goal"
            variant="primary"
            size="lg"
            disabled={!form.ready || form.archiving}
            busy={form.saving}
            onPress={form.save}
          >
            {form.saving ? t("company.goals.sheet.saving") : t("company.goals.sheet.save")}
          </Button>
          {goal ? (
            <Button
              testID="archive-goal"
              variant="quietDanger"
              size="lg"
              disabled={form.saving}
              busy={form.archiving}
              onPress={form.archive}
            >
              {t("company.goals.sheet.archive")}
            </Button>
          ) : null}
        </View>
      }
    >
      <View className="gap-5 px-5">
        <Text size="subhead" tone="ink-2">
          {t("company.goals.sheet.explain")}
        </Text>
        <Field
          testID="goal-title"
          label={t("company.goals.sheet.name")}
          hint={t("company.goals.sheet.nameHint")}
          autoComplete="off"
          maxLength={200}
          value={form.title}
          onChangeText={form.setTitle}
        />
        <View className="flex-row gap-3">
          <View className="flex-3">
            <Field
              testID="goal-target"
              label={t("company.goals.sheet.target")}
              error={form.targetBad ? t("company.goals.sheet.targetInvalid") : undefined}
              keyboardType="numbers-and-punctuation"
              autoComplete="off"
              value={form.target}
              onChangeText={form.setTarget}
            />
          </View>
          <View className="flex-2">
            <Field
              testID="goal-unit"
              label={t("company.goals.sheet.unit")}
              hint={t("company.goals.sheet.unitHint")}
              autoComplete="off"
              maxLength={40}
              value={form.unit}
              onChangeText={form.setUnit}
            />
          </View>
        </View>
        <Field
          testID="goal-source"
          label={t("company.goals.sheet.source")}
          hint={t("company.goals.sheet.sourceHint")}
          error={form.sourceBad ? t("company.goals.sheet.sourceInvalid") : undefined}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          value={form.source}
          onChangeText={form.setSource}
        />
      </View>
    </Sheet>
  );
}

/** Adds a project under a goal, or renames one. */
export function ProjectSheet({
  open,
  onOpenChange,
  goal,
  project,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: Pick<GoalView, "id" | "title">;
  project: { id: string; title: string } | null;
}) {
  const { t } = useTranslation();
  const form = useProjectForm({ goalId: goal.id, project, onDone: () => onOpenChange(false) });
  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={
        project
          ? t("company.goals.projectSheet.editTitle")
          : t("company.goals.projectSheet.newTitle")
      }
      footer={
        <Button
          testID="save-project"
          variant="primary"
          size="lg"
          disabled={!form.ready}
          busy={form.saving}
          onPress={form.save}
        >
          {t("company.goals.projectSheet.save")}
        </Button>
      }
    >
      <View className="gap-5 px-5">
        <Text size="subhead" tone="ink-2">
          {t("company.goals.projectSheet.explain", { goal: goal.title })}
        </Text>
        <Field
          testID="project-title"
          label={t("company.goals.projectSheet.name")}
          autoComplete="off"
          maxLength={200}
          value={form.title}
          onChangeText={form.setTitle}
          returnKeyType="done"
          onSubmitEditing={form.save}
        />
      </View>
    </Sheet>
  );
}
