import type { CARRY_REASONS } from "@novogent/db/schema/carry-on";
import { z } from "zod";

import { scanEndSchema, type ScanEnd } from "../schemas/scan-requests";
import { offerAnswerSchema, type OfferAnswer } from "../schemas/settings-offers";
import { waitEndSchema, type WaitEnd } from "../schemas/wait-end";
import { planEndSchema, type PlanEnd } from "../schemas/plan-end";
import { mailCameSchema, type MailCame } from "../schemas/mail-came";

// The first line of every turn that brings a decision to a Bot (an answer, a silence default or a
// reversal), a person's taking back of an answer to its ask, or how a person's answer to its
// request for a secret or a scan, or to the settings it offered, went, or has it go on with a reply
// that stopped halfway or after something it waited for, or tells it how a plan it handed over ended,
// or brings a mail a person sent to its address. The chat shows such a turn as an event instead of a person's message.

/** The mark a delivered decision's turn starts with. */
export const decisionMark = (id: string) => `[Novogent decision ${id}]`;

const MARK = /^\[Novogent decision ([\w-]{1,64})\]\n?/;

/** The decision a delivered turn brings, and the words the Bot reads after the mark. */
export function readDecisionMark(text: string): { id: string; rest: string } | null {
  const found = MARK.exec(text);
  return found?.[1] ? { id: found[1], rest: text.slice(found[0].length) } : null;
}

/** The mark of a turn that takes back a person's answer, by the answer's record id. */
export const answerMark = (id: string) => `[Novogent answer ${id}]`;

const ANSWER_MARK = /^\[Novogent answer ([\w-]{1,64})\]\n?/;

/** The answer a turn takes back, and the words the Bot reads after the mark. */
export function readAnswerMark(text: string): { id: string; rest: string } | null {
  const found = ANSWER_MARK.exec(text);
  return found?.[1] ? { id: found[1], rest: text.slice(found[0].length) } : null;
}

/** The mark a turn starts with that goes on with a reply a limit or a restart stopped halfway. */
export const carryMark = (reason: (typeof CARRY_REASONS)[number]) => `[Novogent carry ${reason}]`;

/** Whether a turn goes on with a reply that stopped halfway. */
export const isCarryMark = (text: string): boolean => /^\[Novogent carry [a-z]+\]/.test(text);

// Hermes runs the server's turns that queue while a Bot works as one turn and stores them as one
// row, joined by a blank line (`_join` in its `gateway/session_queue_batch.py`).
const FIRST_MARK = /^\[Novogent (?:decision|answer|secret|scan|settings|carry|wait|plan|mail) /;
const LATER_MARK =
  /\n\n(?=\[Novogent (?:decision|answer|secret|scan|settings|carry|wait|plan|mail) )/;

/**
 * The server's turns a stored row holds, in order: one per mark when the row opens with a mark,
 * the whole text otherwise. A person's message opens with their name, so it is never split.
 */
export function markedTurns(text: string): string[] {
  return FIRST_MARK.test(text) ? text.split(LATER_MARK) : [text];
}

// A Bot's request a person answers on a card in its chat (a secret they type, a code they scan, settings they apply)
// ends in a turn that tells the Bot how it went. That turn starts with two lines: the mark (the
// kind, the request by its tool call's id, the outcome), then the detail as one line of JSON, so
// neither a name nor a label can end the line early.

type RequestKind = "secret" | "scan" | "settings" | "wait" | "plan" | "mail";

const requestMark = (kind: RequestKind, call: string, outcome: string, detail: object) =>
  `[Novogent ${kind} ${call} ${outcome}]\n${JSON.stringify(detail)}`;

const REQUEST_MARK =
  /^\[Novogent (secret|scan|settings|wait|plan|mail) ([^\s[\]]{1,200}) ([a-z]{1,16})\]\n([^\n]*)\n?/;

/** The answer a turn of `kind` reports, read with `detail` (which checks the outcome too). */
function readRequestMark<T extends z.ZodType<object>>(
  text: string,
  kind: RequestKind,
  detail: T,
): (z.infer<T> & { call: string; rest: string }) | null {
  const [whole, marked, call, outcome, line] = REQUEST_MARK.exec(text) ?? [];
  if (!whole || marked !== kind || !call) return null;
  let told: unknown;
  try {
    told = JSON.parse(line ?? "");
  } catch {
    return null;
  }
  if (typeof told !== "object" || told === null || Array.isArray(told)) return null;
  const read = detail.safeParse({ ...told, outcome });
  return read.success ? { ...read.data, call, rest: text.slice(whole.length) } : null;
}

/** How a person's answer to a Bot's request for a secret went, as the chat's event tells it. */
export interface SecretMark {
  /** The request, by the id of the Bot's tool call. */
  call: string;
  /** `done`: the action ran with the value; `refused`: it did not take it. */
  outcome: "done" | "refused";
  /** The person who typed the value. */
  by: string;
  /** What the Bot called each value it asked for. */
  labels: string[];
}

const markedSecret = z.object({
  outcome: z.enum(["done", "refused"]),
  by: z.string(),
  labels: z.array(z.string()),
});

/** The two lines a turn that reports a person's answer to a request for a secret starts with. */
export const secretMark = (mark: SecretMark) =>
  requestMark("secret", mark.call, mark.outcome, { by: mark.by, labels: mark.labels });

/** The answer a turn reports, and the words the Bot reads after the mark. */
export function readSecretMark(text: string): (SecretMark & { rest: string }) | null {
  return readRequestMark(text, "secret", markedSecret);
}

/** How a link a person started on a Bot's scan card ended, and who started it. */
export type ScanMark = ScanEnd & { by: string };

const markedScan = scanEndSchema.omit({ call: true }).extend({ by: z.string() });

/** The two lines a turn that reports how a scan card's link ended starts with. */
export const scanMark = ({ call, outcome, ...detail }: ScanMark) =>
  requestMark("scan", call, outcome, detail);

/** How a link ended, as a turn reports it, and the words the Bot reads after the mark. */
export function readScanMark(text: string): (ScanMark & { rest: string }) | null {
  return readRequestMark(text, "scan", markedScan);
}

/** How a person answered the settings a Bot offered, and who they are. */
export type OfferMark = OfferAnswer & { by: string };

const markedOffer = offerAnswerSchema.omit({ call: true }).extend({ by: z.string() });

/** The two lines a turn that reports a person's answer to offered settings starts with. */
export const offerMark = ({ call, outcome, ...detail }: OfferMark) =>
  requestMark("settings", call, outcome, detail);

/** The answer a turn reports, and the words the Bot reads after the mark. */
export function readOfferMark(text: string): (OfferMark & { rest: string }) | null {
  return readRequestMark(text, "settings", markedOffer);
}

/** The two lines a turn starts with that goes on with a chat after something the Bot waited for. */
export const waitMark = ({ id, outcome, label }: WaitEnd) =>
  requestMark("wait", id, outcome, { label });

/** How a wait ended, as the turn that goes on after it reports. */
export function readWaitMark(text: string): WaitEnd | null {
  const read = readRequestMark(text, "wait", waitEndSchema.omit({ id: true }));
  return read && { id: read.call, outcome: read.outcome, label: read.label };
}

const markedPlan = planEndSchema.omit({ id: true }).extend({ outcome: z.literal("ended") });

/** The two lines a turn starts with that tells a Bot how the parts of a plan it handed over ended. */
export const planMark = ({ id, ...detail }: PlanEnd) => requestMark("plan", id, "ended", detail);

export function readPlanMark(text: string): PlanEnd | null {
  const read = readRequestMark(text, "plan", markedPlan);
  return read && { id: read.call, title: read.title, done: read.done, total: read.total };
}

const markedMail = mailCameSchema.omit({ id: true }).extend({ outcome: z.literal("came") });

/** The two lines the turn starts with that brings a person's mail to a Bot. */
export const mailMark = ({ id, ...detail }: MailCame) => requestMark("mail", id, "came", detail);

export function readMailMark(text: string): MailCame | null {
  const read = readRequestMark(text, "mail", markedMail);
  if (!read) return null;
  const { call: id, subject, by, words, files } = read;
  return { id, subject, by, words, files };
}
