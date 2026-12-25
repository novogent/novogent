import type { ShareAsk, ShareOutcome } from "@novogent/api/schemas/memory-shares";

/**
 * What the card of a sentence a Bot asks a person to share shows. `hidden`: the chat does not hold
 * the question (yet), or the sentence can no longer be shared.
 */
export type ShareCardView =
  | { kind: "hidden" }
  | ({ kind: "ask" } & Omit<Extract<ShareAsk, { state: "waiting" }>, "state">)
  | { kind: "answered"; outcome: ShareOutcome };

/**
 * The card's state from the question as the server reads it and from how this person's own answer
 * went. The server's answered state wins, because an owner may have undone or settled it since.
 */
export function shareCardView(
  ask: ShareAsk | undefined,
  outcome: ShareOutcome | null,
): ShareCardView {
  if (ask?.state === "answered") return { kind: "answered", outcome: ask.outcome };
  if (outcome) return { kind: "answered", outcome };
  if (!ask || ask.state === "missing") return { kind: "hidden" };
  const { state: _, ...question } = ask;
  return { kind: "ask", ...question };
}
