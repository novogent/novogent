import type { AppRouterClient } from "@novogent/api/routers/index";
import { memberKeySchema } from "@novogent/api/schemas/company";
import { latinDigits } from "@novogent/api/schemas/fold-text";
import type { GoalView } from "@novogent/api/schemas/goals";
import type { OrgMember } from "@novogent/api/schemas/organization";

import { useCompanyTicks } from "./ticks.ts";

/** Calls `onChange` whenever a goal, a project, a value a Bot read or the work handed over changes. */
export function useGoalTicks({
  client,
  onChange,
}: {
  client: AppRouterClient;
  onChange: () => void;
}): void {
  useCompanyTicks({ client, topic: "goals", onChange });
}

/** Calls `onChange` whenever a title or a reporting line in the organization changes. */
export function useOrganizationTicks({
  client,
  onChange,
}: {
  client: AppRouterClient;
  onChange: () => void;
}): void {
  useCompanyTicks({ client, topic: "organization", onChange });
}

/** Which way a goal's value moved since last week; whether that is better is its `standing`. */
export type GoalTrend = "up" | "down" | "same";

/** This week's value beside last week's, as the Goals screen and the Hub show them. */
export function goalTrend(view: Pick<GoalView, "thisWeek" | "lastWeek">): GoalTrend | null {
  if (!view.thisWeek || !view.lastWeek) return null;
  const change = view.thisWeek.value - view.lastWeek.value;
  return change > 0 ? "up" : change < 0 ? "down" : "same";
}

/** How many of the goals somebody judged stand on track, or null while none has a state. */
export function goalsOnTrack(
  goals: readonly Pick<GoalView, "standing">[],
): { onTrack: number; judged: number } | null {
  const states = goals.flatMap((goal) => goal.standing?.state ?? []);
  if (states.length === 0) return null;
  return { onTrack: states.filter((state) => state === "onTrack").length, judged: states.length };
}

/** Whether a percent of the target says how a goal goes; it misleads for a limit, a range or a yes. */
export const countsUp = ({ kind }: Pick<GoalView, "kind">): boolean =>
  kind === null || kind === "atLeast";

/**
 * The company's goals a Bot works toward: those with work it was handed or handed over, under a
 * project or the goal itself, in the order the goals come. A goal leaves the list when archived.
 */
export function botGoals<G extends Pick<GoalView, "projects" | "work">>(
  goals: readonly G[],
  botId: string,
): G[] {
  const touches = (work: GoalView["work"]) =>
    work.some((item) => item.assignee === botId || item.assignedBy === botId);
  return goals.filter(
    (goal) => touches(goal.work) || goal.projects.some((project) => touches(project.work)),
  );
}

/** A member with those who report to it directly, in chart order. */
export interface OrgBranch {
  member: OrgMember;
  reports: OrgBranch[];
}

/** A member in chart order, with how deep it sits and how many report to it directly. */
export interface OrgNode {
  member: OrgMember;
  depth: number;
  reports: number;
}

const byKindAndName = (a: OrgMember, b: OrgMember) =>
  a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "person" ? -1 : 1;

/**
 * The chart as a tree: the members at the top, each with those who report to it, people before
 * Bots and then by name at each level. A line to someone not in the chart, or a loop the server
 * would have refused, puts the member at the top.
 */
export function orgTree(members: readonly OrgMember[]): OrgBranch[] {
  const keys = new Set(members.map((member) => member.key));
  const under = new Map<string, OrgMember[]>();
  for (const member of members) {
    const above = member.reportsTo && keys.has(member.reportsTo) ? member.reportsTo : null;
    if (above) under.set(above, [...(under.get(above) ?? []), member]);
  }
  const placed = new Set<string>();
  const branch = (member: OrgMember): OrgBranch => {
    placed.add(member.key);
    const reports = [...(under.get(member.key) ?? [])]
      .sort(byKindAndName)
      .filter((report) => !placed.has(report.key))
      .map(branch);
    return { member, reports };
  };
  const tops: OrgBranch[] = [];
  const atTop = members.filter((member) => !member.reportsTo || !keys.has(member.reportsTo));
  for (const member of [...atTop].sort(byKindAndName)) tops.push(branch(member));
  for (const member of [...members].sort(byKindAndName))
    if (!placed.has(member.key)) tops.push(branch(member));
  return tops;
}

/** The chart as a list, depth first, in the order `orgTree` gives. */
export function orgOrder(members: readonly OrgMember[]): OrgNode[] {
  const order: OrgNode[] = [];
  const walk = (branches: OrgBranch[], depth: number) => {
    for (const { member, reports } of branches) {
      order.push({ member, depth, reports: reports.length });
      walk(reports, depth + 1);
    }
  };
  walk(orgTree(members), 0);
  return order;
}

/** The members `key` may report to: everyone but itself and those who report to it, at any depth. */
export function managerChoices(members: readonly OrgMember[], key: string): OrgMember[] {
  const below = new Set([key]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const member of members)
      if (member.reportsTo && below.has(member.reportsTo) && !below.has(member.key)) {
        below.add(member.key);
        grew = true;
      }
  }
  return members.filter((member) => !below.has(member.key)).sort(byKindAndName);
}

/** A Bot's directory entry on one line, its lines joined as the Bots read them in their prompt. */
export function keepsLine(keeps: string): string {
  return keeps
    .split("\n")
    .map((part) => part.trim().replace(/^[-*]\s*/, ""))
    .filter(Boolean)
    .join("; ");
}

/** A member's user ID or company Bot ID, checked by the same schema as the chart. */
export function memberOf(key: string): { kind: "person" | "bot"; ref: string } | null {
  if (!memberKeySchema.safeParse(key).success) return null;
  return key.startsWith("bot:")
    ? { kind: "bot", ref: key.slice(4) }
    : { kind: "person", ref: key.slice(7) };
}

/** How `language` groups thousands and marks a decimal. */
function numberMarks(language: string) {
  const parts = new Intl.NumberFormat(language, { useGrouping: "always" }).formatToParts(12345.6);
  const mark = (type: Intl.NumberFormatPartTypes, usual: string) =>
    parts.find((part) => part.type === type)?.value ?? usual;
  return { group: mark("group", ","), decimal: mark("decimal", ".") };
}

/**
 * A number from what the person typed in their language, or null when it is not one. Turkish
 * groups thousands with a point and writes a decimal comma ("10.000", "12,5"); English the other
 * way round ("10,000", "12.5"). The last group must be three digits, so "1.5" in Turkish is
 * refused; those before it may be two, as Hindi writes "12,34,567".
 */
export function numberFrom(text: string, language: string): number | null {
  const { group, decimal } = numberMarks(language);
  // A space between groups (French, Russian) is dropped with every other one.
  const typed = Array.from(latinDigits(text).replace(/\s/g, ""), (each) => {
    if (each === group || each === "٬") return ",";
    if (each === decimal || each === "٫") return ".";
    return each;
  }).join("");
  if (!/^-?(\d{1,3}(,\d{2,3})*,\d{3}|\d+)(\.\d+)?$/.test(typed)) return null;
  const value = Number(typed.replaceAll(",", ""));
  return Number.isFinite(value) && Math.abs(value) <= 1e12 ? value : null;
}

/** A number as a field shows it for editing in the person's language, without grouping. */
export function numberText(value: number, language: string): string {
  return String(value).replace(".", numberMarks(language).decimal);
}
