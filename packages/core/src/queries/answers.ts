import type { Ask, AskAnswer, AskQuestion } from "@novogent/api/schemas/chat";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  approvalPreview,
  approvalTitle,
  readableAnswer,
  receiptUndo,
  type Receipt,
} from "../index.ts";
import { useApi } from "./api.ts";

type Translate = ReturnType<typeof useTranslation>["t"];

/**
 * Sends an answer to an ask; `receipt` is what its card closes to. False when the Bot no longer
 * waited for it.
 */
export type RespondToAsk = (answer: AskAnswer, receipt: Receipt) => Promise<boolean | void>;

/** What an ask is, in a sentence that names its Bot: the region's name and an approval's title. */
export function askLabel(ask: Ask, botName: string, t: Translate): string {
  switch (ask.kind) {
    case "approval":
      return t(approvalTitle(ask), { name: botName, host: ask.host ?? "" });
    case "question":
      return t("asks.question.from", { name: botName });
    case "secret":
      return t("asks.secret.title", { name: botName });
    case "password":
      return ask.purpose === "sudo"
        ? t("asks.sudo.title", { name: botName })
        : t("asks.unlock.title", { name: botName, what: ask.detail ?? "" });
    case "code":
      return ask.site ? t("asks.code.title", { site: ask.site }) : t("asks.code.titlePlain");
    case "login":
      return t("asks.login.title", { site: ask.site });
  }
}

/** The title of a question ask: its one question, or that there are several. */
export const questionTitle = (questions: readonly AskQuestion[], t: Translate): string =>
  questions.length === 1 ? (questions[0]?.text ?? "") : t("asks.question.several");

/** The heading an ask shows: a question's own words, otherwise what it is. */
export function askHeading(ask: Ask, botName: string, t: Translate): string {
  return ask.kind === "question" ? questionTitle(ask.questions, t) : askLabel(ask, botName, t);
}

/** An ask for a value only the person has: a key, a password, a code or a login. */
export type ValueAsk = Extract<Ask, { kind: "secret" | "password" | "code" | "login" }>;

/** The name of a value ask's field and the note under it. */
export function valueAskWords(
  ask: ValueAsk,
  botName: string,
  t: Translate,
): { label: string; note: string } {
  switch (ask.kind) {
    case "secret":
      return { label: t("asks.secret.field"), note: t("asks.secret.note", { name: botName }) };
    case "code":
      return { label: t("asks.code.field"), note: t("asks.code.note") };
    case "login":
      return { label: t("asks.login.password"), note: t("asks.login.note", { name: botName }) };
    case "password":
      return ask.purpose === "sudo"
        ? { label: t("asks.sudo.field"), note: t("asks.sudo.note") }
        : { label: t("asks.unlock.field"), note: t("asks.unlock.note") };
  }
}

/**
 * Whether the value is for a key or login the Bot keeps, which works for everyone who writes to it,
 * and the person may not give one: the server takes it only from someone who manages the Bot.
 */
export const waitsForManager = (ask: ValueAsk): boolean =>
  (ask.kind === "secret" || ask.kind === "login") && ask.forManager === true;

/** What a typed value is sent as; a login goes as its two parts in one. */
export const valueAnswer = (ask: ValueAsk, value: string, identifier: string): AskAnswer => ({
  kind: "value",
  value:
    ask.kind === "login"
      ? JSON.stringify({ identifier: identifier.trim(), password: value })
      : value.trim(),
});

/**
 * Sends an ask's answers one at a time: `busy` names the one on its way, and a refusal is told.
 * `answer` says whether the Bot took it.
 */
export function useAskAnswer(botName: string, respond: RespondToAsk) {
  const { t } = useTranslation();
  const { tell } = useApi();
  const [busy, setBusy] = useState<string | null>(null);
  const answer = async (key: string, value: AskAnswer, receipt: Receipt): Promise<boolean> => {
    setBusy(key);
    try {
      return (await respond(value, receipt)) !== false;
    } catch {
      tell({ tone: "error", text: t("asks.failed", { name: botName }) });
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { busy, answer };
}

/** Takes back a kept answer (`bots.unanswer`) and refreshes today's answers; refusals are told. */
export function useTakeBack(onBack?: () => void) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => client.bots.unanswer({ id }),
    onSuccess: () => onBack?.(),
    onError: (error) =>
      tell({
        tone: "error",
        text:
          error instanceof ORPCError && error.code === "NOT_UNDOABLE"
            ? t("asks.done.gone")
            : t("asks.done.failed"),
      }),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: orpc.bots.answers.key() }),
  });
}

/** What an answer did, in the words its receipt line uses. */
function receiptWords(receipt: Receipt, t: Translate): string {
  switch (receipt.kind) {
    case "approval":
      return t(`asks.receipt.${receipt.choice}`);
    case "question":
      return t("asks.receipt.answered");
    default:
      return t(`asks.receipt.${receipt.kind}`);
  }
}

/** What an answered ask's card says: what was done and what followed, `back` once taken back. */
export function answeredWords(
  { ask, receipt, botName, back }: { ask: Ask; receipt: Receipt; botName: string; back: boolean },
  t: Translate,
): { title: string; line: string | null } {
  const undo = receiptUndo(receipt);
  if (back)
    return {
      title: t("asks.done.back"),
      line: t(undo === "forget" ? "asks.done.forgot" : "asks.done.mayRun", { name: botName }),
    };
  const asked =
    ask.kind === "question"
      ? questionTitle(ask.questions, t)
      : ask.kind === "approval"
        ? (approvalPreview(ask) ?? askLabel(ask, botName, t))
        : null;
  return {
    title: receiptWords(receipt, t),
    line: receipt.kind === "approval" && !undo ? t("asks.done.ran") : asked,
  };
}

/** The one question whose picked choice an answered question card keeps showing. */
export function answeredQuestion(ask: Ask, receipt: Receipt): AskQuestion | undefined {
  if (ask.kind !== "question" || receipt.kind !== "question") return undefined;
  const lone = ask.questions.length === 1 ? ask.questions[0] : undefined;
  // Words written instead of a choice are said in the card's line.
  return lone && !lone.multiple && lone.choices.includes(receipt.answers[0] ?? "")
    ? lone
    : undefined;
}

/** Whether an ask ended by the person's answer here, which the answered card closes it to. */
export const answeredHere = (receipt: Receipt) =>
  receipt.kind === "approval" ||
  receipt.kind === "question" ||
  receipt.kind === "value" ||
  receipt.kind === "declined";

/** The words of the line that stands where an ask was: what it asked, and how it ended. */
export function endedWords(
  ask: Ask,
  receipt: Receipt,
  t: Translate,
): { asked: string | undefined; text: string } {
  return {
    asked:
      ask.kind === "question" && ask.questions.length === 1 ? ask.questions[0]?.text : undefined,
    text:
      receipt.kind === "question"
        ? receipt.answers.filter(Boolean).map(readableAnswer).join(" · ") ||
          receiptWords(receipt, t)
        : receiptWords(receipt, t),
  };
}
