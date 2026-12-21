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
