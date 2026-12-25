import {
  LATE_MS,
  REMIND_AFTER_MS,
  REMIND_BEFORE_MS,
  type ColleagueAnswer,
  type ColleagueState,
  type ReceivedRequest,
  type SentRequest,
} from "@novogent/api/schemas/colleagues";
import type { HistoryItem } from "@novogent/api/schemas/chat";

import { addDays, weekdayOf } from "../reader-clock.ts";

/** Whether the person still owes an answer; one nobody took back stays a week past its time. */
export const toAnswer = (
  { state, due }: Pick<ReceivedRequest, "state" | "due">,
  now: number,
): boolean => (state === "waiting" || state === "accepted") && now < due + LATE_MS;

/** Whether a request made `at` has a reminder; one due soon after it was made has none. */
export const hasReminder = ({ due, at }: { due: number; at: number }): boolean =>
  due - REMIND_BEFORE_MS >= at + REMIND_AFTER_MS;

/** Whether the moment of a request's reminder has come. */
export const reminderPassed = (request: { due: number; at: number }, now: number): boolean =>
  hasReminder(request) && now >= request.due - REMIND_BEFORE_MS;

/** How a request's answers stand in the summary: what came in first, then who said no. */
export const ANSWER_ORDER = [
  "answered",
  "declined",
  "accepted",
  "waiting",
  "gone",
] as const satisfies readonly ColleagueState[];

/** The answers in the summary's order, each state by name as the server lists them. */
export const inOrder = (answers: readonly ColleagueAnswer[]): ColleagueAnswer[] =>
  ANSWER_ORDER.flatMap((state) => answers.filter((answer) => answer.state === state));

const pending = ({ state }: ColleagueAnswer) => state === "waiting" || state === "accepted";

/** Whether nothing more is waited for: everybody settled it, or its time came. */
export const requestOver = (
  { answers, due }: Pick<SentRequest, "answers" | "due">,
  now: number,
): boolean => now >= due || !answers.some(pending);

/** The strings a request is put into words with. */
type SummaryKey = `colleagues.summary.${Exclude<ColleagueState, "answered">}`;
export type RequestSay<Key extends string> = (key: Key, values?: Record<string, string>) => string;

/**
 * The summary of a request: what each colleague sent, and by name who declined, who accepted and has
 * sent nothing, and who did not answer. It is put together without a model, so no answer is left out
 * or reworded.
 */
export function requestSummary(
  { title, answers }: Pick<SentRequest, "title" | "answers">,
  t: RequestSay<SummaryKey>,
): string {
  const parts = inOrder(answers).map(({ person, state, text }) => {
    if (state === "answered") return `**${person.name}**\n\n${text ?? ""}`;
    const said = t(`colleagues.summary.${state}`);
    return `**${person.name}**: ${said}${state === "declined" && text ? ` (${text})` : ""}`;
  });
  return [`**${title}**`, ...parts].join("\n\n");
}

/**
 * What the colleague's Bot is sent: what is wanted, which names the topic, what to do as the person
 * left it, and that they send the answer themselves. The title stands in bold because a colleague
 * wrote it: a message that starts with their "/" would run as a command.
 */
export const requestMessage = (
  { title, from }: Pick<ReceivedRequest, "title" | "from">,
  prompt: string,
  t: RequestSay<"colleagues.toBot">,
): string =>
  [`**${title}**`, prompt.trim(), t("colleagues.toBot", { name: from.name })]
    .filter(Boolean)
    .join("\n\n");

/** The Bot's words after the person's last message in a chat page, or null while it wrote none. */
export function lastReply(items: readonly HistoryItem[]): string | null {
  const last = items.findLast(
    (item) =>
      item.kind === "message" &&
      (item.role === "user" || (item.via === undefined && item.text.trim() !== "")),
  );
  return last?.kind === "message" && last.role === "assistant" ? last.text.trim() : null;
}

/** The day a new request proposes: the next Friday that is at least two days on. */
export function proposedDay(today: string): string {
  const ahead = (5 - weekdayOf(today) + 7) % 7;
  return addDays(today, ahead < 2 ? ahead + 7 : ahead);
}
