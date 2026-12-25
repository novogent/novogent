import type { ActionArgs } from "./actions";
import { boardDesk } from "./board";
import { keepPulse, pulseOf, type PulseRow } from "./card-runs";
import { nativeCard, workerCardId } from "./company-board";
import type { CompanySource } from "./installations";

// What the plugin reports of a card's run (hermes-plugin/actions.py): each step as it begins and
// ends, and the words that reached the Bot while it worked.

/** Steps that take long by nature: a program, other Bots, a rendering, or an answer waited for. */
export const LONG_STEPS: ReadonlySet<string> = new Set([
  "terminal",
  "process_manage",
  "execute_code",
  "delegate_task",
  "image_generate",
  "video_generate",
  "video_analyze",
  "text_to_speech",
  "computer_use",
  "ask_teammate",
  "message_agent",
  "clarify",
  "request_secret",
  "request_scan",
  "ask_to_take_over",
]);

/** A Bot that only says it is still there has not got further. */
const NO_PROGRESS: ReadonlySet<string> = new Set(["kanban_heartbeat"]);

const NEW = {
  progressAt: null,
  tool: null,
  call: null,
  callAt: null,
  readThrough: null,
  askedAttempt: null,
  quietSince: null,
  lookerBotId: null,
};

/** Hermes hands new comments to a run as one line each, the author first. */
async function readUpTo(source: CompanySource, id: string, texts: readonly string[]) {
  const { detail } = await nativeCard(source, id);
  return detail.comments.reduce((last, { id: number, author, body }) => {
    const line = `- ${author}: ${body.trim()}`;
    return texts.some((text) => text.includes(line)) ? Math.max(last, number) : last;
  }, 0);
}

/**
 * Keeps how the cards these steps belong to get on. Answers the company's id of each card by the
 * one its Bot's own board knows it by; a card that cannot be named here is left out.
 */
export async function noteSteps(
  source: CompanySource,
  botId: string,
  { actions, steps, read }: Pick<ActionArgs, "actions" | "steps" | "read">,
  now = Date.now(),
): Promise<ReadonlyMap<string, string>> {
  const natives = new Set(
    [...actions, ...steps, ...read].flatMap(({ card }) => (card ? [card] : [])),
  );
  const ids = new Map<string, string>();
  for (const native of natives) {
    const id = await workerCardId(source, botId, native).catch(() => null);
    if (!id) continue;
    ids.set(native, id);
    const pulse: PulseRow = {
      ...((await pulseOf(source.db, id)) ?? { cardId: id, ...NEW }),
      heardAt: new Date(now),
    };
    for (const { card, tool, call, at } of steps) {
      if (card !== native) continue;
      // Of two steps at once, the long one says how long to wait.
      if (pulse.tool && LONG_STEPS.has(pulse.tool) && !LONG_STEPS.has(tool)) continue;
      Object.assign(pulse, { tool, call, callAt: new Date(Math.min(at, now)) });
    }
    for (const { card, tool, call, outcome, at } of actions) {
      if (card !== native) continue;
      if (call && call === pulse.call)
        Object.assign(pulse, { tool: null, call: null, callAt: null });
      if (outcome === "ok" && !NO_PROGRESS.has(tool))
        pulse.progressAt = new Date(Math.min(at, now));
    }
    const heard = read.filter(({ card }) => card === native).map(({ text }) => text);
    const through = heard.length ? await readUpTo(source, id, heard).catch(() => 0) : 0;
    if (through > (pulse.readThrough ?? 0)) pulse.readThrough = through;
    await keepPulse(source.db, pulse);
    if (through) boardDesk(source).changed();
  }
  return ids;
}
