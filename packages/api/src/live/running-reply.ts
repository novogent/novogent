import type { ChatEvent } from "../schemas/chat";

/** A reply that is being written, as much of it as a person away from the chat follows. */
export interface RunningReply {
  /** When it began (epoch milliseconds). */
  startedAt: number;
  /** The user id of the person whose message it answers, when the server saw it sent. */
  by: string | null;
  /** The steps of the Bot's plan, without those it dropped; both 0 while it has none. */
  done: number;
  total: number;
  /** The step it works on now, in the Bot's words. */
  step: string | null;
  /** The questions it waits on an answer for. */
  asks: readonly string[];
}

const PERSON = "person:";

/**
 * The reply after one more event of its chat, the same object when nothing changed; null while
 * none is written. A stream that opens again tells the running reply from its start, so what is
 * known is replaced rather than added to.
 */
export function followReply(reply: RunningReply | null, event: ChatEvent): RunningReply | null {
  switch (event.type) {
    case "sync":
      return event.running ? reply : null;
    case "turn.start": {
      const by = event.by?.id?.startsWith(PERSON) ? event.by.id.slice(PERSON.length) : null;
      return { startedAt: event.at, by, done: 0, total: 0, step: null, asks: [] };
    }
    case "turn.end":
      return null;
    case "plan": {
      if (!reply) return null;
      const steps = event.items.filter((item) => item.status !== "cancelled");
      const now = steps.find((item) => item.status === "in_progress");
      return {
        ...reply,
        done: steps.filter((item) => item.status === "completed").length,
        total: steps.length,
        step: now?.text ?? null,
      };
    }
    case "ask.open":
      return reply && !reply.asks.includes(event.ask.id)
        ? { ...reply, asks: [...reply.asks, event.ask.id] }
        : reply;
    case "ask.close":
      return reply?.asks.includes(event.id)
        ? { ...reply, asks: reply.asks.filter((id) => id !== event.id) }
        : reply;
    default:
      return reply;
  }
}
