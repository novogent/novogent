import type { WaitCondition } from "@novogent/db/schema/chat-waits";

import { waitMark } from "../company/decision-mark";
import type { WaitEnd } from "../schemas/wait-end";

const HEARD: Record<WaitEnd["outcome"], string> = {
  met: "What you were waiting for in this chat happened.",
  back: "You set this time yourself to come back to this chat, and it has come.",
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
  if (condition.kind === "time" && outcome === "met")
    return `${waitMark({ id, outcome: "back", label })}
${HEARD.back} Nobody wrote now, so the person may not be here. Read what was said since you set it, then do this and say how it went:
${next}
What needs a person's decision goes to them with escalate. If you have to look once more, you may set one more waits.set with a time; after ten in a row a person has to write first. Do not mention this note.`;
  const met = outcome === "met";
  const look = met && condition.kind !== "time" ? ` ${HELD[condition.kind]}` : "";
  const then = met
    ? `Do now what was agreed for this moment, and say how it went:\n${next}`
    : `Tell the person in one or two sentences that nothing happened and what you had been waiting for. Do not do the step that was meant to follow:\n${next}`;
  return `${waitMark({ id, outcome, label })}
${HEARD[outcome]}${look} What it was: ${JSON.stringify(condition)}
${then}
Set no new wait from here; only a message of the person's does that. Do not mention this note.`;
}

export interface WaitNoted {
  id: string;
  label: string;
  condition: WaitCondition;
  next: string;
}
