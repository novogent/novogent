// Hermes limits message_agent to a local Bot Chat. For topics and cross-home questions the
// server follows one bot_relay.deliver receipt on the destination until the reply settles.

import { randomBytes } from "node:crypto";

import { z } from "zod";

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

/** How Hermes settles a delivery: `settled` with the reply, or one of the ends without one. */
const ENDED = new Set(["failed", "cancelled", "refused"]);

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
    const receipt = await deliver();
    if (receipt.status === "settled") return { status: "answered", reply: receipt.reply ?? "" };
    if (ENDED.has(receipt.status))
      return { status: "failed", error: receipt.error || receipt.reason || receipt.status };
    if (now() >= until) return { status: "waiting" };
    await new Promise((resolve) => setTimeout(resolve, options.pollMs ?? 2000));
  }
}
