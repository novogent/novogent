// Hermes limits message_agent to a local Bot Chat. For topics and cross-home questions the
// server follows one bot_relay.deliver receipt on the destination until the reply settles.

import { randomBytes } from "node:crypto";

import { z } from "zod";

import type { HermesApi } from "./api";
import { assertProfileName } from "./profile-name";

/** What Hermes answers for a delivery, now and on every later call with the same id. */
export const relayReceiptSchema = z.object({
  status: z.string(),
  reply: z.string().nullish(),
  error: z.string().nullish(),
  reason: z.string().nullish(),
});
export type RelayReceipt = z.infer<typeof relayReceiptSchema>;

/** One delivery into a Bot's Bot Chat, written by another Bot of the install. */
export interface TeammateDelivery {
  /** 32 lowercase hex characters; the same id names the same delivery on every call. */
  id: string;
  message: string;
  from: { profile: string; handle: string };
}

export type TeammateAnswer =
  | { status: "answered"; reply: string }
  | { status: "failed"; error: string }
  | { status: "waiting" };

/** A fresh delivery id, in the form Hermes accepts. */
export const deliveryId = (): string => randomBytes(16).toString("hex");

/** The submission a delivery into a person's own conversation is sent under. */
export const relaySubmission = (id: string): string => `relay-${id}`;

/**
 * The delivery a submission carries: one of {@link relaySubmission}, or the name Hermes gives a
 * `bot_relay.deliver` admission and its one retry. Null for any other.
 */
export function deliveryOf(submission: string | null | undefined): string | null {
  const named = /^(?:relay-([0-9a-f]{32})|bot:([0-9a-f]{32}|[0-9a-f]{64})(?::retry)?)$/.exec(
    submission ?? "",
  );
  return named?.[1] ?? named?.[2] ?? null;
}

/**
 * The name Novogent gives the turn Hermes starts in a chat when a card it follows ended or needs a
 * decision. Hermes names such an admission by the chat alone; the card stands in the first line of
 * the note, which Hermes writes before any word of a Bot. Null for any other admission.
 */
export function cardWake(entry: {
  admission_id: string;
  input_id?: string | null | undefined;
  text?: string | null | undefined;
}): string | null {
  if (!entry.input_id?.startsWith('["kanban-wake",')) return null;
  const card = /^\[kanban\][^\n]*?(?<![\w-])(t_[0-9a-f]+)(?![\w-])/.exec(entry.text ?? "")?.[1];
  return card ? `card:${card}:${entry.admission_id}` : null;
}

/** The board's own id of the card a turn named by {@link cardWake} tells of; null for any other. */
export const wakingCard = (submission: string | null | undefined): string | null =>
  /^card:(t_[0-9a-f]+):/.exec(submission ?? "")?.[1] ?? null;

/** The form of the ids Hermes's own `message_agent` makes; Novogent's have half the length. */
export const HERMES_DELIVERY = /^[0-9a-f]{64}$/;

/** How many sessions one reading of questions covers, the limit of the plugin's route. */
export const ASKED_SESSIONS = 100;

/** A session to look for questions in: only the named calls, or all of them. */
export const askedSessionSchema = z.strictObject({
  id: z.string().min(1).max(256),
  calls: z.array(z.string().min(1).max(256)).max(100).nullable(),
});
export type AskedSession = z.infer<typeof askedSessionSchema>;

/** One question a Bot put to a teammate in a session of its own; times in milliseconds. */
export const askedSchema = z.object({
  session: z.string(),
  call: z.string(),
  /** The teammate as the Bot named it; several with commas between them. */
  to: z.string(),
  message: z.string(),
  at: z.number(),
  /** `open` while the tool has not returned, which a run that was cut off stays for good. */
  state: z.enum(["answered", "waiting", "elsewhere", "failed", "told", "open"]),
  reply: z.string().nullable(),
});
export type Asked = z.infer<typeof askedSchema>;

/**
 * What the profile asked its teammates in these sessions and what came back, newest first. Hermes
 * serves a transcript one conversation at a time, so Novogent's plugin picks the questions out.
 */
export async function askedIn(
  hub: { api: Pick<HermesApi, "request"> },
  profile: string,
  sessions: readonly AskedSession[],
): Promise<Asked[]> {
  assertProfileName(profile);
  const { asked } = await hub.api.request("POST", "/api/plugins/novogent/talk/asked", {
    body: { profile, sessions },
    schema: z.object({ asked: z.array(askedSchema) }),
  });
  return asked.map((each) => ({ ...each, at: Math.round(each.at * 1000) }));
}

/** How Hermes settles a delivery: `settled` with the reply, or one of the ends without one. */
const ENDED = new Set(["failed", "cancelled", "refused", "ambiguous"]);

/** What a delivery's receipt says of the answer, by whoever reads it and however late. */
export function answerIn(receipt: RelayReceipt): TeammateAnswer {
  if (receipt.status === "settled") return { status: "answered", reply: receipt.reply ?? "" };
  if (ENDED.has(receipt.status))
    return { status: "failed", error: receipt.error || receipt.reason || receipt.status };
  return { status: "waiting" };
}

/**
 * Delivers once and reads the same delivery's receipt until the teammate's turn settles or
 * `timeoutMs` passes. A delivery still running then is `waiting`: its reply stays in the
 * teammate's Bot Chat.
 */
export async function askTeammate(
  deliver: () => Promise<RelayReceipt>,
  options: { timeoutMs: number; pollMs?: number; now?: () => number },
): Promise<TeammateAnswer> {
  const now = options.now ?? Date.now;
  const until = now() + options.timeoutMs;
  for (;;) {
    const answer = answerIn(await deliver());
    if (answer.status !== "waiting" || now() >= until) return answer;
    await new Promise((resolve) => setTimeout(resolve, options.pollMs ?? 2000));
  }
}
