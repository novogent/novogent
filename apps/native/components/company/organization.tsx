import type { AccessState } from "@novogent/api/schemas/bot-access";
import type { Bot } from "@novogent/api/schemas/bots";
import type { BudgetState } from "@novogent/api/schemas/budget";
import {
  MEMBER_KEEPS_MAX,
  type Organization,
  type OrgMember,
} from "@novogent/api/schemas/organization";
import { keepsLine, linkDirection, type OrgBranch, type RosterRow } from "@novogent/core";
import {
  chartShape,
  type ChartView,
  MEMBER_TITLE_MAX,
  useApi,
  useCrew,
  useHandOver,
  useIdleLine,
  useManagerOptions,
  useMemberDetail,
  useMemberForm,
  useSaveMember,
  useStateCounts,
  useTitleLine,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, MainAction } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { Icon } from "@novogent/ui-native/components/icon";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Sheet } from "@novogent/ui-native/components/sheet";
import { Notice } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import {
  ArrowRightLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Info,
  Network,
  Pencil,
  TriangleAlert,
  Users,
} from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { AutonomyField } from "@/components/company/autonomy";
import { ChoiceList } from "@/components/choice-list";
import { LinkTag } from "@/components/company/bot-links";
import { BudgetMeter, useMoney } from "@/components/company/budget";
import { PersonMark } from "@/components/marks";
import { NeedTag, PresenceDot } from "@/components/roster/row";
import { useRosterWords } from "@/components/roster/words";
import { go } from "@/lib/go";

export { type ChartView, rereadHandedOver } from "@novogent/core/queries";

/** A person's picture or the first letter of their name on a quiet disc; a Bot shows its face. */
export function MemberMark({ member, bot }: { member: OrgMember; bot: Bot | undefined }) {
  return member.kind === "bot" && bot ? (
    <BotFace botId={bot.id} hue={hueForBot(bot)} size={28} />
  ) : (
    <PersonMark name={member.name} picture={member.picture} size={28} />
  );
}

/** A member's face: a Bot's live face with a dot while it works or waits, or a person's picture. */
function MemberFace({
  view,
  member,
  size,
  dot = true,
}: {
  view: ChartView;
  member: OrgMember;
  size: number;
  dot?: boolean;
}) {
  const bot = member.kind === "bot" ? view.bots.get(member.ref) : undefined;
  const row = member.kind === "bot" ? view.rows.get(member.ref) : undefined;
  if (!bot) return <PersonMark name={member.name} picture={member.picture} size={size} />;
  return (
    <View>
      <BotFace botId={bot.id} hue={hueForBot(bot)} size={size} state={row?.face ?? "idle"} />
      {dot && row ? <PresenceDot face={row.face} /> : null}
    </View>
  );
}

function OwnerTag() {
  const { t } = useTranslation();
  return (
    <View className="rounded-full bg-fill-1 px-2 py-0.5">
      <Text size="caption" tone="ink-2" strong>
        {t("company.organization.owner")}
      </Text>
    </View>
  );
}

const COUNT_DOT = {
  working: "bg-success",
  waiting: "bg-warning",
  idle: "border-[1.5px] border-ink-3",
} as const;

/** How many Bots of the chart work, wait for a person and rest, each beside its dot. */
export function StateCounts({ view }: { view: ChartView }) {
  const { t } = useTranslation();
  const items = useStateCounts(view);
  if (items.length === 0) return null;
  return (
    <View
      testID="state-counts"
      accessible
      accessibilityLabel={`${t("company.organization.states")}: ${items
        .map((item) => `${item.label} ${item.count}`)
        .join(", ")}`}
      className="flex-row flex-wrap items-center gap-x-4 gap-y-1 px-1"
    >
      {items.map((item) => (
        <View key={item.key} className="flex-row items-center gap-1.75">
          <View className={`size-2 rounded-full ${COUNT_DOT[item.key]}`} />
          <Text size="footnote" tone="ink-2">
            {item.label}
          </Text>
          <Text size="footnote" tone="ink-3" className="tabular-nums">
            {item.count}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** What a Bot is doing now in words, for the line under its name and for a screen reader. */
function useNowLine() {
  const words = useRosterWords();
  const idle = useIdleLine(words);
  return (row: RosterRow, now: number): string => {
    if (row.subtitle.kind === "ask")
      return [words.need(row.subtitle.need), row.at === null ? null : words.time(row.at, now)]
        .filter(Boolean)
        .join(" · ");
    if (row.face === "offline") return words.subtitle({ kind: "unreachable" });
    if (row.subtitle.kind === "activity" || row.subtitle.kind === "elsewhere")
      return words.subtitle(row.subtitle);
    return idle(row, now);
  };
}

/** Levels of a team indent this far each, up to a depth the narrowest phone still reads. */
const INDENT = 22;
const DEEPEST = 5;

/**
 * The phone's chart: the members at the top on cards of their own, then each team as a card that
 * opens level by level: a lead's button shows those who report to them. A row opens its member.
 */
export function PhoneChart({
  view,
  onOpen,
}: {
  view: ChartView;
  onOpen: (member: OrgMember) => void;
}) {
  const { t } = useTranslation();
  const crew = useCrew();
  const { spine, columns } = chartShape(view.chart);
  // The teams stand open and everything under them closed, until the person says otherwise.
  const [turned, setTurned] = useState<ReadonlySet<string>>(() => new Set());
  const leads = new Set(columns.map((branch) => branch.member.key));
  const isOpen = (key: string) => leads.has(key) !== turned.has(key);
  const toggle = (key: string) =>
    setTurned((before) => {
      const next = new Set(before);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const teams = columns.filter((branch) => branch.reports.length > 0).length;
  const count =
    teams > 0
      ? t("company.organization.teamCount", { count: teams })
      : crew(columns.map((branch) => branch.member));
  const branchRows = (branch: OrgBranch, depth: number): ReactNode => {
    const { member, reports } = branch;
    const open = reports.length > 0 && isOpen(member.key);
    return (
      <View key={member.key}>
        {depth > 0 ? <View className="ms-4 h-px bg-line" /> : null}
        <MemberRow
          view={view}
          branch={branch}
          depth={depth}
          open={open}
          onOpen={onOpen}
          onToggle={() => toggle(member.key)}
        />
        {open ? reports.map((report) => branchRows(report, depth + 1)) : null}
      </View>
    );
  };
  return (
    <View testID="organization-chart" className="gap-3">
      {spine.map(({ member }, index) => (
        <View key={member.key} className="overflow-hidden rounded-3xl bg-elevated shadow-card">
          <MemberRow
            view={view}
            branch={{ member, reports: [] }}
            depth={0}
            open={false}
            onOpen={onOpen}
            aside={index === spine.length - 1 ? count : null}
          />
        </View>
      ))}
      {columns.map((branch) => (
        <View
          key={branch.member.key}
          className={`overflow-hidden rounded-3xl bg-elevated py-1 shadow-card ${spine.length > 0 ? "ms-5" : ""}`}
        >
          {branchRows(branch, 0)}
        </View>
      ))}
    </View>
  );
}

function MemberRow({
  view,
  branch,
  depth,
  open,
  onOpen,
  onToggle,
  aside,
}: {
  view: ChartView;
  branch: OrgBranch;
  depth: number;
  open: boolean;
  onOpen: (member: OrgMember) => void;
  onToggle?: () => void;
  /** Words at the end of the member at the top: how many teams or members stand under them. */
  aside?: string | null;
}) {
  const { t } = useTranslation();
  const crew = useCrew();
  const nowLine = useNowLine();
  const titleLine = useTitleLine(view);
  const { member, reports } = branch;
  const row = member.kind === "bot" ? view.rows.get(member.ref) : undefined;
  const keeps = member.keeps ? keepsLine(member.keeps) : null;
  const manager = view.chart.members.find((each) => each.key === member.reportsTo);
  const team = crew(reports.map((report) => report.member));
  const line = [member.title || !keeps ? titleLine(member) : null, keeps]
    .filter(Boolean)
    .join(" · ");
  return (
    <View
      className="flex-row items-stretch"
      style={{ paddingStart: Math.min(depth, DEEPEST) * INDENT }}
    >
      <Pressable
        testID={`member-${member.key}`}
        accessibilityLabel={[
          member.name,
          member.superadmin ? t("company.organization.owner") : null,
          line,
          row ? nowLine(row, view.now) : null,
          manager ? t("company.organization.reportsTo", { name: manager.name }) : null,
          aside,
        ]
          .filter(Boolean)
          .join(", ")}
        onPress={() => onOpen(member)}
        className="min-h-15 flex-1 flex-row items-center gap-3 py-2 ps-3 pe-2"
      >
        <MemberFace view={view} member={member} size={depth > 0 ? 36 : 40} />
        <View className="flex-1 gap-0.5">
          <View className="flex-row flex-wrap items-center gap-x-2 gap-y-0.5">
            <Text size={depth > 0 ? "subhead" : "body"} strong className="shrink">
              {member.name}
            </Text>
            {member.superadmin ? <OwnerTag /> : null}
            {row?.subtitle.kind === "ask" ? <NeedTag need={row.subtitle.need} /> : null}
          </View>
          <Text size="footnote" tone="ink-2" numberOfLines={2}>
            {line}
          </Text>
        </View>
        {aside ? (
          <Text size="caption" tone="ink-3">
            {aside}
          </Text>
        ) : null}
      </Pressable>
      {reports.length > 0 && onToggle ? (
        <Pressable
          testID={`team-${member.key}`}
          accessibilityLabel={`${t(
            open ? "company.organization.hideTeam" : "company.organization.showTeam",
            { name: member.name },
          )}, ${team ?? ""}`}
          accessibilityState={{ expanded: open }}
          onPress={onToggle}
          className="min-w-11 flex-row items-center justify-center gap-1.5 ps-1 pe-3.5"
        >
          <Text size="caption" tone="ink-3" className="tabular-nums">
            {reports.length}
          </Text>
          <Icon icon={open ? ChevronUp : ChevronDown} size={18} tone="ink-3" />
        </Pressable>
      ) : null}
    </View>
  );
}

const wire = "absolute bg-line-strong";
type CardRole = "top" | "lead" | "member";
type DrawCard = (member: OrgMember, role: CardRole, reports: number, wide?: boolean) => ReactNode;

/**
 * The iPad's chart, drawn at its own size for the canvas that moves and zooms it: the spine centred
 * over one column per team side by side, each lead's card over its members, joined by lines. The
 * picked card is the lime one; `picked` is undefined where a press opens a sheet instead.
 */
export function WideChart({
  view,
  picked,
  onPick,
  access,
}: {
  view: ChartView;
  picked: string | null | undefined;
  onPick: (member: OrgMember) => void;
  /** With it, the cards of the Bots linked to a picked Bot say which way messages may go. */
  access?: AccessState;
}) {
  const { spine, columns } = chartShape(view.chart);
  const joined = spine.length > 0;
  const chosen = view.chart.members.find(({ key, kind }) => key === picked && kind === "bot");
  const card: DrawCard = (member, role, reports, wide = false) => {
    const direction =
      chosen && member.kind === "bot" ? linkDirection(access, chosen.ref, member.ref) : null;
    return (
      <WideCard
        view={view}
        member={member}
        role={role}
        reports={reports}
        wide={wide}
        picked={picked === member.key}
        onPick={onPick}
        tag={chosen && direction ? <LinkTag direction={direction} name={chosen.name} /> : null}
      />
    );
  };
  // Each column draws its own part of the bar from lead to lead, as the columns differ in width.
  const bar = (index: number) =>
    index === 0
      ? "start-31.75 -end-4"
      : index === columns.length - 1
        ? "start-0 w-32"
        : "start-0 -end-4";
  return (
    <View testID="organization-chart" className="items-center">
      {spine.map((branch, index) => (
        <View key={branch.member.key} className="items-center">
          {card(branch.member, index === 0 ? "top" : "lead", 0, true)}
          {index < spine.length - 1 || columns.length > 0 ? (
            <View className="h-7 w-0.5 bg-line-strong" />
          ) : null}
        </View>
      ))}
      <View className={`flex-row items-start gap-x-4 ${joined ? "pt-7" : ""}`}>
        {columns.map((branch, index) => (
          <View key={branch.member.key}>
            {joined ? <View className={`${wire} -top-7 start-31.75 h-7 w-0.5`} /> : null}
            {joined && columns.length > 1 ? (
              <View className={`${wire} -top-7 h-0.5 ${bar(index)}`} />
            ) : null}
            {card(branch.member, "lead", branch.reports.length)}
            <WideReports reports={branch.reports} card={card} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** The members under a card in a wide column, each joined to the line down its lead's side. */
function WideReports({ reports, card }: { reports: OrgBranch[]; card: DrawCard }) {
  return reports.map((report, index) => (
    <View key={report.member.key} className="ms-10.5 mt-3">
      {index < reports.length - 1 ? (
        <View className={`${wire} -start-3.75 -top-3 bottom-0 w-0.5`} />
      ) : null}
      <View>
        <View className={`${wire} -start-3.75 -top-3 bottom-1/2 w-0.5`} />
        <View className={`${wire} -start-3.75 top-1/2 h-0.5 w-3.75`} />
        {card(report.member, "member", report.reports.length)}
      </View>
      <WideReports reports={report.reports} card={card} />
    </View>
  ));
}

const CARD_BOX: Record<CardRole, string> = {
  top: "min-h-17 w-70 gap-3 ps-3 pe-4",
  lead: "min-h-19 w-64 gap-2.5 py-2.5 ps-2 pe-3",
  // A member's card is its lead's less one indent, so the first level lines up with the lead.
  member: "min-h-18.5 w-53.5 gap-2.5 py-2.5 ps-2 pe-3",
};
const CARD_FACE: Record<CardRole, number> = { top: 44, lead: 40, member: 36 };

/** One member's card in the wide chart; pressing it opens the member over the chart. */
function WideCard({
  view,
  member,
  role,
  reports,
  wide,
  picked,
  onPick,
  tag,
}: {
  view: ChartView;
  member: OrgMember;
  role: CardRole;
  /** How many report to the member: a card with a team draws the line down to it. */
  reports: number;
  /** Stands in the chart's middle, at the width of the card at the top. */
  wide: boolean;
  picked: boolean;
  onPick: (member: OrgMember) => void;
  tag: ReactNode;
}) {
  const { t } = useTranslation();
  const crew = useCrew();
  const nowLine = useNowLine();
  const titleLine = useTitleLine(view);
  const row = member.kind === "bot" ? view.rows.get(member.ref) : undefined;
  const manager = view.chart.members.find((each) => each.key === member.reportsTo);
  const team = view.chart.members.filter((each) => each.reportsTo === member.key);
  const led = member.kind === "person" && team.length > 0 ? crew(team) : null;
  const now = row
    ? nowLine(row, view.now)
    : led
      ? t("company.organization.leads", { crew: led })
      : null;
  const tone = picked ? "highlight-ink" : "ink-2";
  const box = wide ? CARD_BOX[role].replace(/\bw-\S+/, "w-70") : CARD_BOX[role];
  return (
    <Pressable
      testID={`member-${member.key}`}
      accessibilityLabel={[
        member.name,
        titleLine(member),
        now,
        manager ? t("company.organization.reportsTo", { name: manager.name }) : null,
      ]
        .filter(Boolean)
        .join(", ")}
      accessibilityState={{ selected: picked }}
      onPress={() => onPick(member)}
      className={`flex-row items-center rounded-2xl ${box} ${picked ? "bg-highlight" : "bg-elevated"}`}
    >
      {role !== "top" && reports > 0 ? (
        <View className="absolute start-6.75 top-1/2 bottom-0 w-0.5 pt-5">
          <View className="flex-1 bg-line-strong" />
        </View>
      ) : null}
      {tag}
      <MemberFace view={view} member={member} size={CARD_FACE[role]} />
      <View className="flex-1">
        <View className="flex-row items-center gap-2">
          <Text
            size={role === "member" ? "subhead" : "body"}
            strong
            tone={picked ? "highlight-ink" : "ink"}
            numberOfLines={1}
            className="shrink"
          >
            {member.name}
          </Text>
          {role === "top" && member.superadmin ? <OwnerTag /> : null}
        </View>
        <Text
          size={role === "top" ? "footnote" : "caption"}
          tone={tone}
          numberOfLines={1}
          className={picked ? "opacity-70" : ""}
        >
          {titleLine(member)}
        </Text>
        {role === "top" || !now ? null : (
          <Text
            size="caption"
            tone={picked ? "highlight-ink" : row?.subtitle.kind === "ask" ? "warning" : "ink-3"}
            numberOfLines={1}
          >
            {now}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

/** What the page opens for a member from their detail. */
export type MemberTask = "move" | "change" | "handOver" | "access";

/**
 * One member in full, beside the wide chart or in a sheet on a phone: whom they report to, their
 * team, what a Bot keeps and spends, and what the reader can do: talk to a Bot and, for the owner,
 * move the member under another, change their place, set who uses them or hand their team over.
 */
export function MemberDetail({
  view,
  member,
  budget,
  inSheet = false,
  onTask,
  onTalk,
}: {
  view: ChartView;
  member: OrgMember;
  budget: BudgetState | undefined;
  /** In a sheet, whose head already names the member. */
  inSheet?: boolean;
  onTask: (task: MemberTask) => void;
  onTalk?: () => void;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const titleLine = useTitleLine(view);
  const detail = useMemberDetail(view, member, budget, useRosterWords());
  const { spend, keeps } = detail;
  return (
    <View testID={`member-detail-${member.key}`} className="gap-4.5">
      <View className="items-start gap-2.5">
        <MemberFace view={view} member={member} size={64} />
        <View className="gap-0.5">
          {inSheet ? null : (
            <Text size="headline" accessibilityRole="header">
              {member.name}
            </Text>
          )}
          <Text size="footnote" tone="ink-2">
            {titleLine(member)}
          </Text>
        </View>
        {detail.status ? <Text size="footnote">{detail.status}</Text> : null}
      </View>
      <View className="gap-3.5 border-t border-line pt-3.5">
        <Term label={t("company.organization.sheet.reportsTo")}>
          <Text size="subhead">{detail.reportsTo}</Text>
        </Term>
        {detail.team ? (
          <Term label={t("company.organization.detail.team")}>
            <Text size="subhead">{detail.team}</Text>
          </Term>
        ) : null}
        {keeps.length > 0 ? (
          <Term label={t("company.organization.detail.keeps")}>
            <View className="flex-row flex-wrap gap-1.5">
              {keeps.map((item) => (
                <View key={item} className="rounded-2xl bg-fill-1 px-2.5 py-1">
                  <Text size="footnote">{item}</Text>
                </View>
              ))}
            </View>
            <Text size="caption" tone="ink-3">
              {t("company.organization.detail.keepsHint", { name: member.name })}
            </Text>
          </Term>
        ) : null}
        {spend ? (
          <Term label={spend.label}>
            <Text size="body" strong className="tabular-nums">
              {money(spend.cents)}
              {spend.rule ? (
                <Text size="subhead" tone="ink-3">
                  {` / ${money(spend.rule.limitCents)}`}
                </Text>
              ) : null}
            </Text>
            {spend.rule ? (
              <BudgetMeter
                share={spend.rule.limitCents > 0 ? spend.cents / spend.rule.limitCents : 1}
                warnPercent={spend.rule.warnPercent}
              />
            ) : null}
          </Term>
        ) : null}
      </View>
      {detail.leads && view.chart.canEdit ? (
        <AutonomyField key={member.key} scope={{ botId: null, team: member.key }} />
      ) : null}
      <View className="gap-2">
        {member.kind === "bot" ? (
          <MainAction
            testID="talk-to-member"
            icon={ArrowUpRight}
            onPress={() => {
              onTalk?.();
              go(`/bots/${member.ref}`);
            }}
          >
            {t("company.organization.detail.talk", { name: member.name })}
          </MainAction>
        ) : null}
        {view.chart.canEdit ? (
          <>
            <Button testID="move-member" icon={Network} onPress={() => onTask("move")}>
              {t("phone.company.moveUnder")}
            </Button>
            <Button testID="change-member" icon={Pencil} onPress={() => onTask("change")}>
              {t("company.organization.change")}
            </Button>
            <Button testID="member-access" icon={Users} onPress={() => onTask("access")}>
              {t(member.kind === "bot" ? "company.access.openBot" : "company.access.openPerson")}
            </Button>
            {detail.leads ? (
              <Button
                testID="hand-over-team"
                icon={ArrowRightLeft}
                onPress={() => onTask("handOver")}
              >
                {t("company.organization.handOver.action")}
              </Button>
            ) : null}
          </>
        ) : null}
      </View>
    </View>
  );
}

function Term({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="gap-1">
      <Text size="caption" tone="ink-3">
        {label}
      </Text>
      {children}
    </View>
  );
}

interface MemberSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chart: Organization;
  member: OrgMember;
}

/**
 * Moves a member under another with one press, with Undo in the message that says so. Their title
 * and what they keep stay as they are.
 */
export function MoveSheet({ open, onOpenChange, chart, member }: MemberSheetProps) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const options = useManagerOptions(chart, member);
  const back = useSaveMember(() => tell({ text: t("company.changes.undoneMemberToast") }));
  const move = useSaveMember(() => undefined);
  const choose = (to: string) => {
    if (move.isPending || to === (member.reportsTo ?? "")) return;
    move.mutate(
      { key: member.key, reportsTo: to === "" ? null : to },
      {
        onSuccess: () => {
          onOpenChange(false);
          const lead = options.find((option) => option.value === to)?.label;
          tell({
            text:
              to === ""
                ? t("phone.company.movedToTop", { name: member.name })
                : t("phone.company.moved", { name: member.name, to: lead }),
            action: {
              label: t("company.changes.undo"),
              onPress: () => back.mutate({ key: member.key, reportsTo: member.reportsTo }),
            },
          });
        },
      },
    );
  };
  return (
    <Sheet open={open} onClose={() => onOpenChange(false)} title={t("phone.company.moveUnder")}>
      <View
        testID="move-choices"
        pointerEvents={move.isPending ? "none" : "auto"}
        className="gap-4 px-5"
      >
        <Text size="subhead" tone="ink-2">
          {t("company.organization.sheet.explain", { name: member.name })}
        </Text>
        <ChoiceList
          legend={t("company.organization.sheet.reportsTo")}
          value={member.reportsTo ?? ""}
          options={options}
          onChange={choose}
        />
      </View>
    </Sheet>
  );
}

/**
 * Sets whom a member reports to and, for a person, their title, for a Bot what it keeps; a Bot's
 * title is its description, edited on its page. The superadmin only.
 */
export function MemberSheet({ open, onOpenChange, chart, member }: MemberSheetProps) {
  const { t } = useTranslation();
  const form = useMemberForm(chart, member, () => onOpenChange(false));
  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={t("company.organization.sheet.title", { name: member.name })}
      footer={
        <Button
          testID="save-member"
          variant="primary"
          size="lg"
          busy={form.saving}
          onPress={form.save}
        >
          {t(form.saving ? "company.organization.sheet.saving" : "company.organization.sheet.save")}
        </Button>
      }
    >
      <View className="gap-5 px-5">
        <Text size="subhead" tone="ink-2">
          {t("company.organization.sheet.explain", { name: member.name })}
        </Text>
        {member.kind === "person" ? (
          <Field
            testID="member-title"
            label={t("company.organization.sheet.personTitle")}
            hint={t("company.organization.sheet.personTitleHint", { name: member.name })}
            autoComplete="organization-title"
            maxLength={MEMBER_TITLE_MAX}
            value={form.title}
            onChangeText={form.setTitle}
          />
        ) : (
          <>
            <Notice icon={Info}>
              {member.title
                ? t("company.organization.sheet.botTitle", { title: member.title })
                : t("company.organization.sheet.botNoTitle")}
            </Notice>
            <Field
              testID="member-keeps"
              label={t("company.organization.sheet.keeps", { name: member.name })}
              hint={t("company.organization.sheet.keepsHint", { name: member.name })}
              multiline
              maxLength={MEMBER_KEEPS_MAX}
              value={form.keeps}
              onChangeText={form.setKeeps}
            />
          </>
        )}
        <ChoiceList
          legend={t("company.organization.sheet.reportsTo")}
          value={form.reportsTo}
          onChange={form.setReportsTo}
          options={form.options}
        />
      </View>
    </Sheet>
  );
}

/**
 * Hands the team `member` leads to another member: its lines, its team budget and its memory move
 * as one change, undone as one from the change log. Facts the hand-over could not move keep the
 * sheet open, so a second hand-over moves them.
 */
export function HandOverSheet({ open, onOpenChange, chart, member }: MemberSheetProps) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const { to, setTo, lead, factsLeft, options, busy, run } = useHandOver(chart, member, {
    onDone: () => onOpenChange(false),
    onMoved: (title, summary) => tell({ text: [title, summary].filter(Boolean).join(" ") }),
  });
  return (
    <Sheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={t("company.organization.handOver.title")}
      footer={
        <Button
          testID="hand-over"
          variant="primary"
          size="lg"
          disabled={!lead}
          busy={busy}
          onPress={run}
        >
          {busy
            ? t("company.organization.handOver.working")
            : lead
              ? t("company.organization.handOver.actionTo", { to: lead.name })
              : t("company.organization.handOver.action")}
        </Button>
      }
    >
      <View className="gap-4 px-5">
        <Text size="subhead" tone="ink-2">
          {t("company.organization.handOver.explain", { name: member.name })}
        </Text>
        {factsLeft > 0 ? (
          <Notice tone="warning" icon={TriangleAlert}>
            {t("company.organization.handOver.factsLeft", { count: factsLeft })}
          </Notice>
        ) : null}
        <ChoiceList
          legend={t("company.organization.handOver.to")}
          value={to}
          onChange={setTo}
          options={options}
        />
      </View>
    </Sheet>
  );
}
