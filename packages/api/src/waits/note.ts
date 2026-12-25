import type { WaitCondition } from "@novogent/db/schema/chat-waits";

import { waitMark } from "../company/decision-mark";
import type { WaitEnd } from "../schemas/wait-end";

const HEARD: Record<WaitEnd["outcome"], string> = {
  met: "What you were waiting for in this chat happened.",
  deadline:
    "The time of a wait in this chat is up, and what you were waiting for did not happen. The wait has ended.",
  gone: "What you were waiting for in this chat can no longer happen: the task or the question is gone, was closed another way, or the person may no longer see it. The wait has ended.",
};

const HELD: Record<Exclude<WaitCondition["kind"], "time">, string> = {
  page: "Novogent read the page without a model, so read it yourself before you rely on it.",
  card: "Read the card before you rely on it.",
  answer: "Read the answer before you rely on it.",
};

/** What the Bot reads as it goes on with a chat after a wait. */
export function waitNote(
  { id, label, condition, next }: WaitNoted,
  outcome: WaitEnd["outcome"],
): string {
  const met = outcome === "met";
  const look = met && condition.kind !== "time" ? ` ${HELD[condition.kind]}` : "";
  const then = met
    ? `Do now what was agreed for this moment, and say how it went:\n${next}`
    : `Tell the person in one or two sentences that nothing happened and what you had been waiting for. Do not do the step that was meant to follow:\n${next}`;
  return `${waitMark({ id, outcome, label })}
${met && condition.kind === "time" ? "The time you were waiting for in this chat has come." : HEARD[outcome]}${look} What it was: ${JSON.stringify(condition)}
${then}
Set no new wait from here; only a message of the person's does that. Do not mention this note.`;
}

export interface WaitNoted {
  id: string;
  label: string;
  condition: WaitCondition;
  next: string;
}
