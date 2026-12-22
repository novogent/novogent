import type { Database } from "@novogent/db";
import { BOT_CHAT, readConversationsWith, solePerson } from "@novogent/auth/conversations";

import { runRoutineAction } from "./ability-dispatch";
import type { CompanySource } from "./installations";
import { toDelivery, type RoutineResult } from "./routine-actions";

type Job = Extract<RoutineResult, { op: "update" }>["value"]["job"];

/**
 * Whether the Bot Chat is this person's, so a routine of theirs may have its result reviewed there:
 * Hermes delivers a result to that chat and to no other.
 */
export async function holdsBotChat(db: Database, botId: string, userId: string): Promise<boolean> {
  const { main } = await readConversationsWith(db, userId, botId);
  return main === BOT_CHAT || (main === null && (await solePerson(db)) === userId);
}

/**
 * Keeps the result of a routine that runs for `userId` as a card when it would go into another
 * person's Bot Chat; answers the changed job, or null when nothing had to change.
 */
export async function keepResultPrivate(
  source: CompanySource,
  botId: string,
  routineId: string,
  userId: string | null,
  signal?: AbortSignal,
): Promise<Job | null> {
  if (userId !== null && (await holdsBotChat(source.db, botId, userId))) return null;
  const found = await runRoutineAction(source, botId, { op: "get", routineId }, signal);
  if (found.op !== "get") return null;
  const { profile, deliver, failure_deliver } = found.value.job;
  if (![deliver, failure_deliver].some((to) => toDelivery(profile, to).chat)) return null;
  const changed = await runRoutineAction(
    source,
    botId,
    { op: "update", routineId, result: "card" },
    signal,
  );
  if (changed.op !== "update") throw new Error("Hermes did not move the routine's result.");
  return changed.value.job;
}
