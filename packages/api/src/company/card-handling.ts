import type { CardHandling } from "../schemas/board";

// How a card is to be handled stands in its own words in Hermes, so every Bot that opens it reads it.
// It tells the Bot what to do and holds nothing back: what may go outside is the policy's to decide.

const HEADS = {
  plan: "How to handle it: plan it with the person first.",
  prepare: "How to handle it: prepare it, the person decides.",
} as const;

const REST = {
  plan: "Change and send nothing yet. Write the plan as a comment on this card, then block the card with kind needs_input and ask whether to go on that way. Start the work once their answer on this card agrees. A card you hand a part of it on with says the same.",
  prepare:
    "Do everything up to the step that sends, publishes, pays, books or deletes something. Then block the card with kind needs_input, say where the prepared work lies and ask what you need decided. Finish it as their answer on this card says. A card you hand a part of it on with says the same.",
} as const;

const KINDS = ["plan", "prepare"] as const;

/** The paragraph that tells a Bot how to handle a card; empty for the ordinary way. */
export const handlingLine = (handling: CardHandling): string =>
  handling === "handle" ? "" : `${HEADS[handling]} ${REST[handling]}`;

/** A card's words without that paragraph at their end, and how the card is handled. */
export function splitHandling(kept: string): { body: string; handling: CardHandling } {
  const at = kept.lastIndexOf("\n\n");
  const last = at < 0 ? kept : kept.slice(at + 2);
  const handling = KINDS.find((kind) => last.startsWith(HEADS[kind]) && !last.includes("\n"));
  if (!handling) return { body: kept, handling: "handle" };
  return { body: at < 0 ? "" : kept.slice(0, at), handling };
}
