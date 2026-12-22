import type { AccessState } from "@novogent/api/schemas/bot-access";
import type { Bot } from "@novogent/api/schemas/bots";
import type { BudgetState } from "@novogent/api/schemas/budget";
import {
  MEMBER_KEEPS_MAX,
  type HandOverResult,
  type Organization,
  type OrgMember,
} from "@novogent/api/schemas/organization";
import {
  keepsLine,
  keptBy,
  managerChoices,
  orgOrder,
  orgTree,
  type OrgBranch,
  type RosterRow,
} from "@novogent/core";
import { joinList, useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, MainActionIcon, mainActionClass } from "@novogent/ui/components/button";
import { Field, Input, Textarea } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { ORPCError } from "@orpc/client";
import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { BotFace } from "@/components/bot-face";
import { Sheet } from "@/components/bot-page/sheet";
import { ChoiceList } from "@/components/choice-list";
import { linkDirection, LinkTag } from "@/components/company/bot-links";
import { BudgetMeter, useMoney } from "@/components/company/budget";
import { rereadMemories } from "@/components/memory/learned-facts";
import { PersonMark } from "@/components/person-mark";
import { NeedTag, PresenceDot, showsStateDot, STATE_DOT } from "@/components/roster/row";
import { useRosterWords } from "@/components/roster/words";
import { Notice } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

/** A person's picture or the first letter of their name on a quiet disc; a Bot shows its face. */
export function MemberMark({ member, bot }: { member: OrgMember; bot: Bot | undefined }) {
  if (member.kind === "bot" && bot) {
    const hue = hueForBot(bot);
    return (
      <span className="shrink-0">
        <BotFace botId={bot.id} hue={hue} size={28} />
      </span>
    );
  }
  return (
    <PersonMark
      name={member.name}
      picture={member.picture}
      className="size-7 bg-fill-2 text-subhead text-ink-2"
    />
  );
}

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

/**
 * The chart as it is drawn: a spine of cards down its middle, then the branches its columns start
 * from. The spine opens with the one member at the top, or the owner when several are and the
 * owner reports to no one; the others with no line then hang from the owner, the company's head.
 * It runs on through each member that alone holds the level below and leads a team of its own.
 */
function chartShape(chart: Organization): { spine: OrgBranch[]; columns: OrgBranch[] } {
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
function useTitleLine(view: ChartView): (member: OrgMember) => string {
  const { t } = useTranslation();
  return (member) => {
    const title = member.title ?? t("company.organization.noTitle");
    return member.key === view.self ? t("company.organization.you", { title }) : title;
  };
}

const FACE_DISC = {
  26: "size-6.5 text-caption",
  36: "size-9 text-footnote",
  40: "size-10 text-footnote",
  44: "size-11 text-subhead",
  64: "size-16 text-title",
} as const;

/**
 * A member's face: a Bot's live face with a dot while it works or waits, a person's picture or
 * letter, the reader's own on the ink. Inside a picked card the quiet disc takes the lime's ink.
 */
function MemberFace({
  view,
  member,
  size,
  dot = true,
}: {
  view: ChartView;
  member: OrgMember;
  size: keyof typeof FACE_DISC;
  dot?: boolean;
}) {
  const bot = member.kind === "bot" ? view.bots.get(member.ref) : undefined;
  const row = member.kind === "bot" ? view.rows.get(member.ref) : undefined;
  if (bot)
    return (
      <span className="relative shrink-0">
        <BotFace botId={bot.id} hue={hueForBot(bot)} size={size} state={row?.face ?? "idle"} />
        {dot && row ? (
          <PresenceDot face={row.face} className="group-aria-pressed/card:ring-highlight" />
        ) : null}
      </span>
    );
  return (
    <PersonMark
      name={member.name}
      picture={member.picture}
      className={cn(
        FACE_DISC[size],
        member.key === view.self
          ? "bg-accent text-accent-ink"
          : "bg-bg text-ink-2 group-aria-pressed/card:bg-highlight-ink/8 group-aria-pressed/card:text-highlight-ink/70",
      )}
    />
  );
}

function OwnerTag() {
  const { t } = useTranslation();
  return (
    <span className="inline-flex h-5.5 shrink-0 items-center rounded-full bg-fill-1 px-2 text-caption font-medium text-ink-2 group-aria-pressed/card:bg-highlight-ink/8 group-aria-pressed/card:text-highlight-ink/70">
      {t("company.organization.owner")}
    </span>
  );
}

/**
 * What a Bot is doing now on one line: its work, shimmering; what it waits for behind the lime
 * tag, with when it asked; or how long it has rested. On a picked card the lime's ink holds it.
 */
function BotNow({ row, now, picked = false }: { row: RosterRow; now: number; picked?: boolean }) {
  const { t } = useTranslation();
  const words = useRosterWords();
  const quiet = cn("truncate", picked ? "text-highlight-ink/60" : "text-ink-3");
  if (row.subtitle.kind === "ask")
    return (
      <>
        <span
          className={cn("contents", picked && "[&>span]:bg-highlight-ink [&>span]:text-highlight")}
        >
          <NeedTag need={row.subtitle.need} />
        </span>
        {row.at !== null ? <span className={quiet}>{words.time(row.at, now)}</span> : null}
      </>
    );
  if (row.subtitle.kind === "activity" || row.subtitle.kind === "elsewhere")
    return (
      <span className={cn("truncate", picked ? "text-highlight-ink/70" : "text-shimmer")}>
        {words.subtitle(row.subtitle)}
      </span>
    );
  if (row.face === "offline")
    return <span className={quiet}>{words.subtitle({ kind: "unreachable" })}</span>;
  return (
    <span className={quiet}>
      {row.at !== null
        ? t("company.organization.idleSince", { when: words.time(row.at, now) })
        : t("company.organization.idle")}
    </span>
  );
}

/** How many Bots of the chart work, wait for a person and rest, each beside its dot. */
export function StateCounts({ view }: { view: ChartView }) {
  const { t } = useTranslation();
  const rows = view.chart.members
    .filter((member) => member.kind === "bot")
    .flatMap((member) => view.rows.get(member.ref) ?? []);
  if (rows.length === 0) return null;
  const working = rows.filter((row) => keptBy("working", row.face)).length;
  const waiting = rows.filter((row) => keptBy("waiting", row.face)).length;
  const idle = rows.filter((row) => row.face === "idle" || row.face === "done").length;
  const items = [
    { key: "working", label: t("roster.filter.working"), count: working, dot: "bg-success" },
    { key: "waiting", label: t("roster.filter.waitingForYou"), count: waiting, dot: "bg-warning" },
    {
      key: "idle",
      label: t("company.organization.idle"),
      count: idle,
      dot: "ring-[1.5px] ring-ink-3 ring-inset",
    },
  ];
  return (
    <ul aria-label={t("company.organization.states")} className="flex h-8.5 items-center gap-4">
      {items.map((item) => (
        <li
          key={item.key}
          data-state-count={item.key}
          className="flex items-center gap-1.75 text-footnote text-ink-2 compact:text-subhead"
        >
          <span aria-hidden className={cn("size-2 shrink-0 rounded-full", item.dot)} />
          {item.label}
          <span className="text-ink-3 tabular-nums">{item.count}</span>
        </li>
      ))}
    </ul>
  );
}

const wire = "pointer-events-none absolute bg-line-strong";

/**
 * The phone's chart: the member at the top on its own card, then each team as a card whose head
 * folds the members under it, joined by lines. Nested lists, so a screen reader tells each level.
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
  const titleLine = useTitleLine(view);
  const { spine, columns } = chartShape(view.chart);
  const joined = spine.length > 0;
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (key: string) =>
    setFolded((before) => {
      const next = new Set(before);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const teams =
    columns.length > 0 ? (
      <ul
        aria-label={joined ? t("company.organization.teams") : t("company.organization.chart")}
        id={joined ? undefined : "organization-chart"}
        className={cn("relative", joined && "ms-12.5")}
      >
        {columns.map((branch, index) => (
          <PhoneTeam
            key={branch.member.key}
            view={view}
            branch={branch}
            joined={joined}
            last={index === columns.length - 1}
            open={!folded.has(branch.member.key)}
            onToggle={() => toggle(branch.member.key)}
            onOpen={onOpen}
          />
        ))}
      </ul>
    ) : null;
  if (!joined) return teams;
  const leads = columns.filter((branch) => branch.reports.length > 0).length;
  const count =
    leads > 0
      ? t("company.organization.teamCount", { count: leads })
      : crew(columns.map((branch) => branch.member));
  // Each card of the spine is a level of its own, the one under it nested in its item.
  const level = (index: number): ReactNode => {
    const branch = spine[index];
    if (!branch) return teams;
    const { member } = branch;
    const last = index === spine.length - 1;
    return (
      <li className={cn(index > 0 && "relative mt-3")}>
        {index > 0 ? (
          <span aria-hidden className={cn(wire, "start-8.25 -top-3 h-3 w-0.5")} />
        ) : null}
        <button
          type="button"
          data-member={member.key}
          data-reports-to={member.reportsTo ?? undefined}
          onClick={() => onOpen(member)}
          className="pressable flex h-17 w-full items-center gap-3 rounded-3xl bg-elevated ps-3 pe-4 text-start"
        >
          <MemberFace view={view} member={member} size={44} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate font-heading text-body">{member.name}</span>
              {member.superadmin ? <OwnerTag /> : null}
            </span>
            <span className="truncate text-footnote text-ink-2">{titleLine(member)}</span>
          </span>
          {last && count ? (
            <span className="shrink-0 text-caption text-ink-3 tabular-nums">{count}</span>
          ) : null}
        </button>
        {last ? teams : <ul>{level(index + 1)}</ul>}
      </li>
    );
  };
  return (
    <ul id="organization-chart" aria-label={t("company.organization.chart")}>
      {level(0)}
    </ul>
  );
}

/** One team on a phone: its lead's head, which folds the team, and its members under it. */
function PhoneTeam({
  view,
  branch,
  joined,
  last,
  open,
  onToggle,
  onOpen,
}: {
  view: ChartView;
  branch: OrgBranch;
  /** Hangs from the member at the top: lines join it to the one above. */
  joined: boolean;
  last: boolean;
  open: boolean;
  onToggle: () => void;
  onOpen: (member: OrgMember) => void;
}) {
  const { t } = useTranslation();
  const crew = useCrew();
  const titleLine = useTitleLine(view);
  const { member, reports } = branch;
  const shown = open && reports.length > 0;
  return (
    <li className="relative mt-3">
      {joined ? (
        <>
          <span
            aria-hidden
            className={cn(
              wire,
              "-start-4.25 -top-3 w-0.5",
              last ? "h-11.25" : "h-[calc(100%+0.75rem)]",
            )}
          />
          <span aria-hidden className={cn(wire, "-start-4.25 top-7.75 h-0.5 w-4.25")} />
        </>
      ) : null}
      <div
        className={cn(
          "relative flex h-16 items-stretch bg-elevated",
          shown ? "rounded-t-3xl" : "rounded-3xl",
        )}
      >
        {shown ? <span aria-hidden className={cn(wire, "start-7.75 top-13 h-3 w-0.5")} /> : null}
        <button
          type="button"
          data-member={member.key}
          data-reports-to={member.reportsTo ?? undefined}
          onClick={() => onOpen(member)}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-s-3xl ps-3 pe-2 text-start"
        >
          <MemberFace view={view} member={member} size={40} />
          <span className="flex min-w-0 flex-1 flex-col gap-px">
            <span className="truncate font-heading text-body">{member.name}</span>
            <span className="truncate text-footnote text-ink-2">{titleLine(member)}</span>
          </span>
        </button>
        {reports.length > 0 ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            className="flex shrink-0 items-center gap-2 rounded-e-3xl ps-1 pe-3.5"
          >
            {open ? null : (
              <span aria-hidden className="flex">
                {reports.slice(0, 2).map((report) => (
                  <span key={report.member.key} className="not-first:-ms-2">
                    <MemberFace view={view} member={report.member} size={26} dot={false} />
                  </span>
                ))}
              </span>
            )}
            {/* Named by its words rather than a label, so the count a person sees is in its name. */}
            <span className="sr-only">
              {t(open ? "company.organization.hideTeam" : "company.organization.showTeam", {
                name: member.name,
              })}
            </span>
            <span className="text-caption text-ink-3 tabular-nums">
              {crew(reports.map((report) => report.member))}
            </span>
            <ChevronDown
              aria-hidden
              className={cn(
                "size-4.5 text-ink-3 transition-transform duration-200 motion-reduce:transition-none",
                open && "rotate-180",
              )}
            />
          </button>
        ) : null}
      </div>
      {shown ? (
        <ul>
          {reports.map((report, index) => (
            <PhoneMember
              key={report.member.key}
              view={view}
              branch={report}
              depth={0}
              rails={[]}
              last={index === reports.length - 1}
              end={index === reports.length - 1}
              onOpen={onOpen}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** Where a member's line runs on a phone, by how deep it hangs under its team's head. */
const lineAt = (depth: number) => 31 + 39 * depth;

/** One member in a phone team's card: a row joined to the one above, its own team nested under it. */
function PhoneMember({
  view,
  branch,
  depth,
  rails,
  last,
  end,
  onOpen,
}: {
  view: ChartView;
  branch: OrgBranch;
  depth: number;
  /** Lines of the levels above that run on past this row to a later member. */
  rails: readonly number[];
  last: boolean;
  /** The last row of the card, which rounds its foot. */
  end: boolean;
  onOpen: (member: OrgMember) => void;
}) {
  const { member, reports } = branch;
  const at = lineAt(depth);
  const row = member.kind === "bot" ? view.rows.get(member.ref) : undefined;
  const title = member.title ?? null;
  const keeps = member.keeps ? keepsLine(member.keeps) : null;
  const { t } = useTranslation();
  return (
    <li>
      <button
        type="button"
        data-member={member.key}
        data-reports-to={member.reportsTo ?? undefined}
        onClick={() => onOpen(member)}
        className={cn(
          "relative flex min-h-15 w-full items-center gap-2.5 bg-elevated py-2 pe-3.5 text-start",
          end && reports.length === 0 && "rounded-b-3xl",
        )}
        style={{ paddingInlineStart: at + 21 }}
      >
        {rails.map((rail) => (
          <span
            key={rail}
            aria-hidden
            className={cn(wire, "inset-y-0 w-0.5")}
            style={{ insetInlineStart: rail }}
          />
        ))}
        <span
          aria-hidden
          className={cn(wire, "top-0 w-0.5", last ? "h-7.75" : "h-full")}
          style={{ insetInlineStart: at }}
        />
        <span
          aria-hidden
          className={cn(wire, "top-7.25 h-0.5 w-4.25")}
          style={{ insetInlineStart: at }}
        />
        {reports.length > 0 ? (
          <span
            aria-hidden
            className={cn(wire, "top-12 bottom-0 w-0.5")}
            style={{ insetInlineStart: lineAt(depth + 1) }}
          />
        ) : null}
        <MemberFace view={view} member={member} size={36} />
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-heading text-subhead">{member.name}</span>
            {row?.subtitle.kind === "ask" ? <NeedTag need={row.subtitle.need} /> : null}
          </span>
          <span className="truncate text-footnote text-ink-2">
            {title ?? (keeps ? null : t("company.organization.noTitle"))}
            {keeps ? (
              <span data-keeps>
                {title ? " · " : null}
                {keeps}
              </span>
            ) : null}
          </span>
        </span>
      </button>
      {reports.length > 0 ? (
        <ul>
          {reports.map((report, index) => (
            <PhoneMember
              key={report.member.key}
              view={view}
              branch={report}
              depth={depth + 1}
              rails={last ? rails : [...rails, at]}
              last={index === reports.length - 1}
              end={end && index === reports.length - 1}
              onOpen={onOpen}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/**
 * The wide chart, drawn at its own size for the canvas that moves and zooms it: the spine centred
 * over one column per team side by side, each lead's card over its members, joined by lines. Cards
 * keep their width at every depth, so a deeper team only makes its column wider. The picked card is
 * the lime one; `picked` is undefined where a press opens a sheet instead.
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
  const { t } = useTranslation();
  const { spine, columns } = chartShape(view.chart);
  const joined = spine.length > 0;
  const chosen = view.chart.members.find(({ key, kind }) => key === picked && kind === "bot");
  const tag = (member: OrgMember) => {
    const direction =
      chosen && member.kind === "bot" ? linkDirection(access, chosen.ref, member.ref) : null;
    return chosen && direction ? <LinkTag direction={direction} name={chosen.name} /> : null;
  };
  const card = (member: OrgMember, role: CardRole, reports: number, className?: string) => (
    <WideCard
      view={view}
      member={member}
      role={role}
      reports={reports}
      picked={picked === undefined ? undefined : picked === member.key}
      onPick={onPick}
      tag={tag(member)}
      className={className}
    />
  );
  // Each column draws its own part of the bar from lead to lead, as the columns differ in width.
  const bar = (index: number) =>
    index === 0
      ? "start-[calc(8rem-1px)] -end-4"
      : index === columns.length - 1
        ? "start-0 end-[calc(100%-8rem-1px)]"
        : "start-0 -end-4";
  const teams =
    columns.length > 0 ? (
      <ul
        id={joined ? undefined : "organization-chart"}
        aria-label={joined ? t("company.organization.teams") : t("company.organization.chart")}
        className={cn("flex items-start gap-x-4", joined && "pt-7")}
      >
        {columns.map((branch, index) => (
          <li key={branch.member.key} className="relative shrink-0">
            {joined ? (
              <span aria-hidden className={cn(wire, "-top-7 start-[calc(8rem-1px)] h-7 w-0.5")} />
            ) : null}
            {joined && columns.length > 1 ? (
              <span aria-hidden className={cn(wire, "-top-7 h-0.5", bar(index))} />
            ) : null}
            {card(branch.member, "lead", branch.reports.length)}
            <WideReports reports={branch.reports} card={card} />
          </li>
        ))}
      </ul>
    ) : null;
  if (!joined) return teams;
  // The spine's cards stand centred one over the other, each a level nested in the one above;
  // under the head a Bot's card keeps its line of what it does now. Their lines run down the middle.
  const level = (index: number): ReactNode => {
    const branch = spine[index];
    if (!branch) return teams;
    const last = index === spine.length - 1;
    return (
      <li className="flex flex-col items-center">
        {card(branch.member, index === 0 ? "top" : "lead", 0, "w-70")}
        {!last || columns.length > 0 ? (
          <span aria-hidden className="h-7 w-0.5 bg-line-strong" />
        ) : null}
        {last ? teams : <ul className="flex flex-col items-center">{level(index + 1)}</ul>}
      </li>
    );
  };
  return (
    <ul
      id="organization-chart"
      aria-label={t("company.organization.chart")}
      className="flex flex-col items-center"
    >
      {level(0)}
    </ul>
  );
}

type CardRole = "top" | "lead" | "member";

/** The members under a card in a wide column, each joined to the line down its lead's side. */
function WideReports({
  reports,
  card,
}: {
  reports: OrgBranch[];
  card: (member: OrgMember, role: CardRole, reports: number) => ReactNode;
}) {
  if (reports.length === 0) return null;
  return (
    <ul>
      {reports.map((report, index) => {
        const last = index === reports.length - 1;
        return (
          <li key={report.member.key} className="relative ms-10.5 mt-3">
            {last ? null : (
              <span
                aria-hidden
                className={cn(wire, "-start-3.75 -top-3 h-[calc(100%+0.75rem)] w-0.5")}
              />
            )}
            <div className="relative">
              {last ? (
                <span
                  aria-hidden
                  className={cn(wire, "-start-3.75 -top-3 h-[calc(50%+0.8125rem)] w-0.5")}
                />
              ) : null}
              <span
                aria-hidden
                className={cn(wire, "-start-3.75 top-[calc(50%-1px)] h-0.5 w-3.75")}
              />
              {card(report.member, "member", report.reports.length)}
            </div>
            <WideReports reports={report.reports} card={card} />
          </li>
        );
      })}
    </ul>
  );
}

/** One member's card in the wide chart; pressing it opens the member over the chart. */
function WideCard({
  view,
  member,
  role,
  reports,
  picked,
  onPick,
  tag,
  className,
}: {
  view: ChartView;
  member: OrgMember;
  role: CardRole;
  /** How many report to the member: a card with a team draws the line down to it. */
  reports: number;
  /** Undefined where the card opens a sheet and is never the picked one. */
  picked: boolean | undefined;
  onPick: (member: OrgMember) => void;
  tag: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation();
  const crew = useCrew();
  const titleLine = useTitleLine(view);
  const row = member.kind === "bot" ? view.rows.get(member.ref) : undefined;
  const manager = member.reportsTo
    ? view.chart.members.find((each) => each.key === member.reportsTo)
    : undefined;
  const team = view.chart.members.filter((each) => each.reportsTo === member.key);
  const led = member.kind === "person" && team.length > 0 ? crew(team) : null;
  return (
    <button
      type="button"
      data-member={member.key}
      data-reports-to={member.reportsTo ?? undefined}
      aria-pressed={picked}
      onClick={() => onPick(member)}
      className={cn(
        "group/card relative flex items-center rounded-2xl bg-elevated text-start transition-colors duration-150 hover:ring-2 hover:ring-line hover:ring-inset aria-pressed:bg-highlight aria-pressed:text-highlight-ink aria-pressed:ring-0",
        // A member's card is its lead's less one indent, so the first level lines up with the lead.
        role === "top"
          ? "h-17 w-70 gap-3 ps-3 pe-4"
          : cn("gap-2.5 py-2.5 ps-2 pe-3", role === "lead" ? "min-h-19 w-64" : "min-h-18.5 w-53.5"),
        className,
      )}
    >
      {tag}
      {role !== "top" && reports > 0 ? (
        <span
          aria-hidden
          className={cn(
            wire,
            "start-6.75 bottom-0 w-0.5 group-aria-pressed/card:bg-highlight-ink/30",
            role === "lead" ? "h-[calc(50%-1.25rem)]" : "h-[calc(50%-1.125rem)]",
          )}
        />
      ) : null}
      <MemberFace
        view={view}
        member={member}
        size={role === "top" ? 44 : role === "lead" ? 40 : 36}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "truncate font-heading",
              role === "member"
                ? "text-subhead compact:text-title"
                : "text-body compact:text-title",
            )}
          >
            {member.name}
          </span>
          {role === "top" && member.superadmin ? <OwnerTag /> : null}
        </span>
        <span
          className={cn(
            "truncate text-ink-2 group-aria-pressed/card:text-highlight-ink/70",
            role === "top"
              ? "text-footnote compact:text-subhead"
              : "text-caption compact:text-footnote",
          )}
        >
          {titleLine(member)}
        </span>
        {role === "top" ? null : (
          <span className="flex h-5.5 min-w-0 items-center gap-1.5 text-caption compact:text-footnote">
            {row ? (
              <BotNow row={row} now={view.now} picked={picked === true} />
            ) : led ? (
              <span className="truncate text-ink-3 group-aria-pressed/card:text-highlight-ink/60">
                {t("company.organization.leads", { crew: led })}
              </span>
            ) : null}
          </span>
        )}
        {manager ? (
          <span className="sr-only">
            {t("company.organization.reportsTo", { name: manager.name })}
          </span>
        ) : null}
      </span>
    </button>
  );
}

/**
 * One member in full, beside the wide chart or in a sheet on a phone: whom they report to, their
 * team, what a Bot keeps and spends, and what the reader can do: talk to a Bot and, for the owner,
 * change the member's place or hand their team over.
 */
export function MemberDetail({
  view,
  member,
  budget,
  inSheet = false,
  onChange,
  onHandOver,
  onAccess,
}: {
  view: ChartView;
  member: OrgMember;
  budget: BudgetState | undefined;
  /** In a sheet, whose head already names the member. */
  inSheet?: boolean;
  onChange: (member: OrgMember) => void;
  onHandOver: (member: OrgMember) => void;
  onAccess: (member: OrgMember) => void;
}) {
  const { t, i18n } = useTranslation();
  const words = useRosterWords();
  const money = useMoney();
  const titleLine = useTitleLine(view);
  const { chart } = view;
  const row = member.kind === "bot" ? view.rows.get(member.ref) : undefined;
  const manager = member.reportsTo
    ? chart.members.find((each) => each.key === member.reportsTo)
    : undefined;
  const team = chart.members.filter((each) => each.reportsTo === member.key);
  const keeps = member.keeps ? keepsLine(member.keeps).split("; ") : [];
  const leads = chart.teams.includes(member.key);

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
    if (
      row.face === "offline" ||
      row.subtitle.kind === "activity" ||
      row.subtitle.kind === "elsewhere"
    )
      return words.subtitle(row.face === "offline" ? { kind: "unreachable" } : row.subtitle);
    return row.at !== null
      ? t("company.organization.idleSince", { when: words.time(row.at, view.now) })
      : t("company.organization.idle");
  })();
  const dot = row && showsStateDot(row.face) ? STATE_DOT[row.face] : null;

  const spend = (() => {
    if (!budget) return null;
    if (member.kind === "bot") {
      const own = budget.bots.find((each) => each.botId === member.ref);
      const rule = budget.rules.find((each) => each.botId === member.ref);
      return {
        label: t("company.organization.detail.spent"),
        cents: Math.round((own?.spent ?? 0) * 100),
        rule,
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

  return (
    <div data-member-detail={member.key} className="flex flex-col gap-4.5">
      <div className="flex flex-col items-start gap-2.5">
        <MemberFace view={view} member={member} size={64} dot={false} />
        {inSheet ? null : (
          <div className="min-w-0">
            <h2 className="font-heading text-headline break-words">{member.name}</h2>
            <p className="text-footnote text-ink-2 compact:text-subhead">{titleLine(member)}</p>
          </div>
        )}
        {status ? (
          <p className="flex items-center gap-1.75 text-footnote compact:text-subhead">
            {dot ? <span aria-hidden className={cn("size-2 shrink-0 rounded-full", dot)} /> : null}
            <span className="min-w-0">{status}</span>
          </p>
        ) : null}
      </div>
      <dl className="flex flex-col gap-3.5 pt-3.5 hairline-t">
        <DetailTerm label={t("company.organization.sheet.reportsTo")}>
          {manager
            ? `${manager.name} · ${manager.title ?? t("company.organization.noTitle")}`
            : drawnAtTop(chart, member)
              ? t("company.organization.detail.top")
              : t("company.organization.detail.noLine")}
        </DetailTerm>
        {team.length > 0 ? (
          <DetailTerm label={t("company.organization.detail.team")}>
            {joinList(
              team.map((each) => each.name),
              i18n.language,
            )}
          </DetailTerm>
        ) : null}
        {keeps.length > 0 ? (
          <div>
            <dt className="mb-1 text-caption text-ink-3 compact:text-footnote">
              {t("company.organization.detail.keeps")}
            </dt>
            <dd data-keeps className="flex flex-wrap gap-1.5">
              {keeps.map((item) => (
                <span
                  key={item}
                  className="flex min-h-7 items-center rounded-full bg-fill-1 px-2.5 py-1 text-footnote break-words compact:text-subhead"
                >
                  {item}
                </span>
              ))}
            </dd>
            <dd className="mt-1.5 text-caption text-ink-3 compact:text-footnote">
              {t("company.organization.detail.keepsHint", { name: member.name })}
            </dd>
          </div>
        ) : null}
        {spend ? (
          <div>
            <dt className="mb-1 text-caption text-ink-3 compact:text-footnote">{spend.label}</dt>
            <dd className="flex flex-col gap-1.5">
              <span className="text-subhead tabular-nums compact:text-body">
                <span className="font-heading text-body compact:text-title">
                  {money(spend.cents)}
                </span>
                {spend.rule ? (
                  <span className="text-ink-3"> / {money(spend.rule.limitCents)}</span>
                ) : null}
              </span>
              {spend.rule ? (
                <BudgetMeter
                  share={spend.rule.limitCents > 0 ? spend.cents / spend.rule.limitCents : 1}
                  warnPercent={spend.rule.warnPercent}
                />
              ) : null}
            </dd>
          </div>
        ) : null}
      </dl>
      {member.kind === "bot" || chart.canEdit ? (
        <div className="flex flex-col gap-2">
          {member.kind === "bot" ? (
            <Link
              to="/bots/$botId"
              params={{ botId: member.ref }}
              className={cn(mainActionClass, "h-12 w-full justify-between")}
            >
              <span className="truncate">
                {t("company.organization.detail.talk", { name: member.name })}
              </span>
              <MainActionIcon>
                <ArrowUpRight aria-hidden />
              </MainActionIcon>
            </Link>
          ) : null}
          {chart.canEdit ? (
            <Button data-action="member-access" onClick={() => onAccess(member)}>
              {t(member.kind === "bot" ? "company.access.openBot" : "company.access.openPerson")}
              <span className="sr-only"> {member.name}</span>
            </Button>
          ) : null}
          {chart.canEdit ? (
            <div className="flex gap-2">
              <Button
                data-action="change-member"
                onClick={() => onChange(member)}
                className="flex-1"
              >
                {t("company.organization.change")}
                <span className="sr-only"> {member.name}</span>
              </Button>
              {leads ? (
                <Button
                  data-action="hand-over-team"
                  onClick={() => onHandOver(member)}
                  className="flex-1"
                >
                  {t("company.organization.handOver.action")}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function DetailTerm({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="mb-1 text-caption text-ink-3 compact:text-footnote">{label}</dt>
      <dd className="text-subhead break-words compact:text-body">{children}</dd>
    </div>
  );
}

/**
 * Sets whom a member reports to and, for a person, their title, for a Bot what it keeps; a Bot's
 * title is its description, edited on its page. The superadmin only; each change is in the change
 * log with its undo.
 */
export function MemberSheet({
  open,
  onOpenChange,
  chart,
  member,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chart: Organization;
  member: OrgMember;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const formId = useId();
  const [title, setTitle] = useState(member.kind === "person" ? (member.title ?? "") : "");
  const [reportsTo, setReportsTo] = useState(member.reportsTo ?? "");
  const [keeps, setKeeps] = useState(member.keeps ?? "");
  const choices = managerChoices(chart.members, member.key);
  const save = useMutation({
    mutationFn: () =>
      client.organization.set({
        key: member.key,
        reportsTo: reportsTo === "" ? null : reportsTo,
        ...(member.kind === "person"
          ? { title: title.trim() === "" ? null : title.trim() }
          : { keeps: keeps.trim() === "" ? null : keeps.trim() }),
      }),
    onSuccess: (next) => {
      queryClient.setQueryData(orpc.organization.chart.queryKey(), next);
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      toast(t("company.organization.sheet.saved"));
      onOpenChange(false);
    },
    onError: (error) =>
      toast.error(
        error instanceof ORPCError && error.code === "CYCLE"
          ? t("company.organization.sheet.loop")
          : t("company.organization.sheet.saveFailed"),
      ),
  });
  const onSave = (event: FormEvent) => {
    event.preventDefault();
    if (!save.isPending) save.mutate();
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("company.organization.sheet.title", { name: member.name })}
      description={t("company.organization.sheet.explain", { name: member.name })}
      footer={
        <Button variant="primary" size="lg" type="submit" form={formId} busy={save.isPending}>
          {save.isPending
            ? t("company.organization.sheet.saving")
            : t("company.organization.sheet.save")}
        </Button>
      }
    >
      <form id={formId} onSubmit={onSave} className="space-y-5">
        {member.kind === "person" ? (
          <Field
            label={t("company.organization.sheet.personTitle")}
            hint={t("company.organization.sheet.personTitleHint", { name: member.name })}
          >
            {({ id, describedBy }) => (
              <Input
                id={id}
                name="title"
                autoComplete="organization-title"
                maxLength={80}
                value={title}
                aria-describedby={describedBy}
                onChange={(event) => setTitle(event.target.value)}
              />
            )}
          </Field>
        ) : (
          <>
            <Notice>
              {member.title
                ? t("company.organization.sheet.botTitle", { title: member.title })
                : t("company.organization.sheet.botNoTitle")}
            </Notice>
            <Field
              label={t("company.organization.sheet.keeps", { name: member.name })}
              hint={t("company.organization.sheet.keepsHint", { name: member.name })}
            >
              {({ id, describedBy }) => (
                <Textarea
                  id={id}
                  name="keeps"
                  rows={4}
                  maxLength={MEMBER_KEEPS_MAX}
                  value={keeps}
                  aria-describedby={describedBy}
                  onChange={(event) => setKeeps(event.target.value)}
                />
              )}
            </Field>
          </>
        )}
        <ChoiceList
          legend={t("company.organization.sheet.reportsTo")}
          value={reportsTo}
          onChange={setReportsTo}
          options={[
            {
              value: "",
              label: t("company.organization.sheet.nobody"),
              hint: t("company.organization.sheet.nobodyHint"),
            },
            ...choices.map((choice) => ({
              value: choice.key,
              label: choice.name,
              hint: choice.title ?? t("company.organization.noTitle"),
            })),
          ]}
        />
      </form>
    </Sheet>
  );
}

/** Rereads what a hand-over, or its undo, moved: the chart, the budgets and the memories. */
export function rereadHandedOver(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: orpc.organization.chart.key() });
  void queryClient.invalidateQueries({ queryKey: orpc.budget.key() });
  void rereadMemories(queryClient);
}

/**
 * Hands the team `member` leads to another member: its lines, its team budget and its memory move
 * as one change, undone as one from the change log. Facts the hand-over could not move keep the
 * sheet open, so a second hand-over moves them.
 */
export function HandOverSheet({
  open,
  onOpenChange,
  chart,
  member,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chart: Organization;
  member: OrgMember;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [to, setTo] = useState("");
  const [factsLeft, setFactsLeft] = useState(0);
  const lead = chart.members.find((each) => each.key === to);
  const choices = orgOrder(chart.members)
    .map((node) => node.member)
    .filter((each) => each.key !== member.key);
  const handOver = useMutation({
    mutationFn: () => client.organization.handOver({ from: member.key, to }),
    onSuccess: (result: HandOverResult) => {
      queryClient.setQueryData(orpc.organization.chart.queryKey(), result.chart);
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      rereadHandedOver(queryClient);
      const names = { from: member.name, to: lead?.name ?? "" };
      const summary = [
        result.lines > 0 ? t("company.organization.handOver.lines", { count: result.lines }) : null,
        result.budget === "moved" ? t("company.organization.handOver.budgetMoved") : null,
        result.budget === "kept" ? t("company.organization.handOver.budgetKept", names) : null,
        result.facts > 0 ? t("company.organization.handOver.facts", { count: result.facts }) : null,
        result.factsLeft > 0
          ? t("company.organization.handOver.factsLeft", { count: result.factsLeft })
          : null,
      ].filter(Boolean);
      toast(t("company.organization.handOver.done", names), {
        description: summary.length > 0 ? summary.join(" ") : undefined,
      });
      setFactsLeft(result.factsLeft);
      if (result.factsLeft === 0) onOpenChange(false);
    },
    onError: (error) =>
      toast.error(
        !(error instanceof ORPCError)
          ? t("company.organization.handOver.failed")
          : error.code === "NOTHING_TO_HAND_OVER"
            ? t("company.organization.handOver.nothing", { name: member.name })
            : error.code === "CYCLE"
              ? t("company.organization.sheet.loop")
              : error.code === "NOT_FOUND"
                ? t("company.organization.handOver.missing")
                : t("company.organization.handOver.failed"),
      ),
  });

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("company.organization.handOver.title")}
      description={t("company.organization.handOver.explain", { name: member.name })}
      footer={
        <Button
          variant="primary"
          size="lg"
          data-action="hand-over"
          disabled={!lead}
          busy={handOver.isPending}
          onClick={() => {
            if (lead && !handOver.isPending) handOver.mutate();
          }}
        >
          {handOver.isPending
            ? t("company.organization.handOver.working")
            : lead
              ? t("company.organization.handOver.actionTo", { to: lead.name })
              : t("company.organization.handOver.action")}
        </Button>
      }
    >
      <div data-hand-over={member.key} className="space-y-4">
        {factsLeft > 0 ? (
          <Notice tone="warning" role="status">
            {t("company.organization.handOver.factsLeft", { count: factsLeft })}
          </Notice>
        ) : null}
        <ChoiceList
          legend={t("company.organization.handOver.to")}
          value={to}
          onChange={setTo}
          options={choices.map((choice) => ({
            value: choice.key,
            label: choice.name,
            hint: choice.title ?? t("company.organization.noTitle"),
          }))}
        />
      </div>
    </Sheet>
  );
}
