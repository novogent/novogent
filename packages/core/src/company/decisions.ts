import type { AppRouterClient } from "@novogent/api/routers/index";
import {
  FROM_NOW_ON,
  lastsUntil,
  OWN_ANSWER,
  type DecisionView,
} from "@novogent/api/schemas/company";

import { widgetFigure } from "../chat/widgets.ts";
import { useCompanyTicks } from "./ticks.ts";

/**
 * The money a decision spends or commits in the reader's language, in its own currency ("₺4.500");
 * null when its Bot named none.
 */
export function decisionAmount(view: Pick<DecisionView, "amount">, locale: string): string | null {
  return view.amount ? widgetFigure(view.amount.value, view.amount.currency, locale).main : null;
}

/** The words of one of a decision's options, by its id. */
export function optionLabel(view: Pick<DecisionView, "options">, id: string | null): string | null {
  return view.options.find((option) => option.id === id)?.label ?? null;
}

/** Whether a person answered in their own words, which the note holds, instead of picking an option. */
export function answeredInOwnWords(view: Pick<DecisionView, "choice">): boolean {
  return view.choice === OWN_ANSWER;
}

/**
 * Whether a person's answer lets the Bot do the same from now on, until its days end or somebody
 * takes it back.
 */
export function allowsFromNowOn(
  view: Pick<DecisionView, "choice" | "data" | "settledAt" | "settledBy" | "reversedBy">,
): boolean {
  return (
    view.choice === FROM_NOW_ON &&
    view.settledBy?.kind === "person" &&
    view.reversedBy === null &&
    (lastsUntil(view, view.settledAt ?? 0) ?? Infinity) > Date.now()
  );
}

/** The decision that let the Bot send this message or decide this itself; null when none did. */
export function allowedBy(view: Pick<DecisionView, "kind" | "data">): string | null {
  const under = view.kind === "draft" || view.kind === "decision" ? view.data?.under : null;
  return typeof under === "string" ? under : null;
}

/** Whether the message went out without anyone asked, by a permission or by the policy. */
export const sentUnasked = (view: Pick<DecisionView, "kind" | "data">): boolean =>
  view.kind === "draft" && (allowedBy(view) !== null || view.data?.open === true);

/** The ways of sending a held draft holds: a tool's name, or `terminal:` and a kind of command. */
export function sendWays(view: Pick<DecisionView, "data">): string[] {
  const ways = view.data?.ways;
  return Array.isArray(ways) ? ways.filter((way) => typeof way === "string") : [];
}

/**
 * Where a decision stands, as every screen words it: an escalation, a held draft, a takeover
 * request or a changed working rule waiting for a person or answered by one, one its silence default
 * settled, one that closed
 * with its card before an answer, a decision a Bot made itself, a reversal, or a change of the
 * operating policy.
 */
export type DecisionState =
  | "waiting"
  | "answered"
  | "silence"
  | "closed"
  | "bot"
  | "reversal"
  | "change";

export function decisionState(
  view: Pick<DecisionView, "kind" | "status" | "settledBy" | "choice">,
): DecisionState {
  if (
    view.kind === "escalation" ||
    view.kind === "draft" ||
    view.kind === "takeover" ||
    view.kind === "review" ||
    view.kind === "rule"
  ) {
    if (view.status === "pending") return "waiting";
    if (view.settledBy?.kind !== "system") return "answered";
    // A rule's record closes when a newer change of the rule takes its place.
    return view.choice === null || view.kind === "rule" ? "closed" : "silence";
  }
  if (view.kind === "decision") return "bot";
  if (view.kind === "reversal") return "reversal";
  return "change";
}

/**
 * Options a reversal may switch an answered escalation to: every one but the standing choice, and
 * never one that lasts, which is given only in answer to the question.
 */
export function reversalOptions(view: DecisionView, standing: string | null) {
  return view.options.filter((option) => option.id !== standing && option.id !== FROM_NOW_ON);
}

/**
 * Calls `onChange` whenever a decision changes anywhere in the company (a Bot escalated, someone
 * answered, a deadline passed), so a client reads its decisions again without a reload.
 */
export function useDecisionTicks({
  client,
  onChange,
}: {
  client: AppRouterClient;
  onChange: () => void;
}): void {
  useCompanyTicks({ client, topic: "decisions", onChange });
}
