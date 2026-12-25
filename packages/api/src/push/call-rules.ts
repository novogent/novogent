import type { CallChoices, CallWhy } from "../schemas/calls";
import type { BotNotifyLevel, NoteFact } from "../schemas/notifications";

// Whether a matter rings, decided from facts alone. Every unclear case is settled towards silence.

/** The four reasons a Bot may call for, each with its own switch. */
export type CallReason = "asked" | "waiting" | "stopped" | "own";

/** Rings to one person lie at least this far apart, except for calls they asked for. */
export const RING_GAP_MS = 10 * 60_000;
/** How often one Bot rings one person on its own judgment in a day of the person's clock. */
export const OWN_RINGS_A_DAY = 2;

export interface RingFacts {
  reason: CallReason;
  choices: CallChoices;
  /** How much the person hears from the Bot. */
  level: BotNotifyLevel;
  /** The person lets this Bot call. */
  botMay: boolean;
  /** The Bot's word that the person asked counts. */
  botAsked: boolean;
  /** The person chose this Bot for calls on its own judgment. */
  botOwn: boolean;
  quiet: boolean;
  /** The conversation is open in front of the person. */
  viewing: boolean;
  onCall: boolean;
  /** Another call rings for the person. */
  ringing: boolean;
  /** This matter rang, or was held back, before. */
  repeated: boolean;
  /** Since the person's last ring, whoever rang; null when nothing rang yet. */
  sinceRingMs: number | null;
  /** The Bot's rings on its own judgment today, on the person's clock. */
  ownRingsToday: number;
}

/** Why a matter does not ring. */
export type RingRefusal =
  | "repeated"
  | "off"
  | "reasonOff"
  | "botOff"
  | "notAsked"
  | "notChosen"
  | "quiet"
  | "viewing"
  | "onCall"
  | "ringing"
  | "gap"
  | "daily";

/** Null when the matter rings now, else the first rule that holds it back. */
export function ringRefusal(facts: RingFacts): RingRefusal | null {
  const { reason, choices } = facts;
  const own = reason === "own";
  if (facts.repeated) return "repeated";
  if (!choices.on) return "off";
  if (!choices[reason]) return "reasonOff";
  if (!facts.botMay || facts.level === "off") return "botOff";
  if (reason === "asked" && !facts.botAsked) return "notAsked";
  if (own && !facts.botOwn) return "notChosen";
  if (facts.quiet && !(own && choices.ownInQuietHours)) return "quiet";
  // Who asks for a call mostly asks in the conversation in front of them.
  if (facts.viewing && reason !== "asked") return "viewing";
  if (facts.onCall) return "onCall";
  if (facts.ringing) return "ringing";
  if (reason !== "asked" && facts.sinceRingMs !== null && facts.sinceRingMs < RING_GAP_MS)
    return "gap";
  if (own && facts.ownRingsToday >= OWN_RINGS_A_DAY) return "daily";
  return null;
}

/** What the Bot reads when its call does not ring. */
export const REFUSAL_WORDS: Record<RingRefusal, string> = {
  repeated:
    "You already tried to call about this matter, so nothing rang and no new note was left.",
  off: "The person does not let Bots call them.",
  reasonOff: "The person does not take calls for this reason.",
  botOff: "The person does not take calls from you.",
  notAsked:
    "The person said that they had not asked for an earlier call of yours, so you no longer ring " +
    "as asked. Only they can allow it again, in Settings, Notifications.",
  notChosen: "The person has not chosen you for calls on your own judgment.",
  quiet: "It is in the person's quiet hours.",
  viewing: "The person has this conversation open in front of them, so write to them there.",
  onCall: "The person is in a call already.",
  ringing: "Another call is ringing for the person.",
  gap: "The person was called less than ten minutes ago.",
  daily: "You already rang the person twice today on your own judgment.",
};

/**
 * What a noticed fact would ring for, with the words of the call; null for one that never does. An
 * ordinary reply, whatever happens in a group and a budget that belongs to no one Bot are among those.
 */
export function callFor(fact: NoteFact): { reason: "waiting" | "stopped"; why: CallWhy } | null {
  switch (fact.kind) {
    case "ask":
      return {
        reason: "waiting",
        why: {
          kind: "question",
          text: (fact.ask.kind === "question" && fact.ask.questions[0]?.text.trim()) || null,
        },
      };
    case "decision":
      // Its first note already rang, and a reminder is only a note.
      return fact.reminder
        ? null
        : { reason: "waiting", why: { kind: "decision", title: fact.title } };
    case "review":
      return { reason: "waiting", why: { kind: fact.kind, title: fact.title } };
    case "takeover":
      return { reason: "waiting", why: { kind: "takeover", step: fact.step } };
    case "replyFailed":
      return { reason: "stopped", why: { kind: "replyFailed" } };
    case "routineFailed":
      return { reason: "stopped", why: { kind: "routineFailed", routine: fact.routine } };
    case "budget":
      return fact.botId && fact.event === "stopped" && !fact.plan
        ? { reason: "stopped", why: { kind: "budget" } }
        : null;
    default:
      return null;
  }
}
