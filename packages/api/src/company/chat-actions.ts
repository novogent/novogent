import { answerAction, answerResult, executeAnswer } from "./answer-actions";

import { historyAction, historyResult, executeHistory } from "./history-actions";
import { voiceAction, voiceResult, executeVoice } from "./voice-actions";
import type { HermesHub } from "@novogent/hermes";
import { z } from "zod";

import type { TurnComputer } from "../devices/desk";
import { controlAction, controlResult, executeControl } from "./chat-controls";
import { messageAction, messageResult, executeMessage, promptOf } from "./message-actions";
import { topicAction, topicResult, executeTopic } from "./topic-actions";

export const chatAction = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("topic"), action: topicAction }),
  z.strictObject({ kind: z.literal("answer"), action: answerAction }),
  z.strictObject({ kind: z.literal("history"), action: historyAction }),
  z.strictObject({ kind: z.literal("voice"), action: voiceAction }),
  z.strictObject({ kind: z.literal("control"), action: controlAction }),
  z.strictObject({ kind: z.literal("message"), action: messageAction }),
]);
export const chatResult = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("topic"), result: topicResult }),
  z.strictObject({ kind: z.literal("answer"), result: answerResult }),
  z.strictObject({ kind: z.literal("history"), result: historyResult }),
  z.strictObject({ kind: z.literal("voice"), result: voiceResult }),
  z.strictObject({ kind: z.literal("control"), result: controlResult }),
  z.strictObject({ kind: z.literal("message"), result: messageResult }),
]);
export type ChatAction = z.infer<typeof chatAction>;
export type ChatResult = z.infer<typeof chatResult>;
export function turnOf(request: ChatAction) {
  if (request.kind === "answer" && request.action.op === "tell") {
    const { author, topic } = request.action;
    return author ? { author, topic } : null;
  }
  if (request.kind === "voice" && request.action.part.op === "commit") return request.action;
  if (request.kind !== "message") return null;
  const prompt = promptOf(request.action);
  return prompt && !("hidden" in prompt && prompt.hidden) ? prompt : null;
}

export async function executeChat(
  hub: HermesHub,
  profile: string,
  request: ChatAction,
  operation: string,
  source: string,
  computer?: TurnComputer | null,
): Promise<ChatResult> {
  const { kind, action } = request;
  switch (kind) {
    case "answer":
      return { kind, result: await executeAnswer(hub, profile, action, operation) };
    case "history":
      return { kind, result: await executeHistory(hub, profile, action) };
    case "voice":
      return { kind, result: await executeVoice(hub, profile, action, operation, source) };
    case "topic":
      return { kind, result: await executeTopic(hub, profile, action) };
    case "control":
      return { kind, result: await executeControl(hub, profile, action) };
    case "message":
      return { kind, result: await executeMessage(hub, profile, action, operation, computer) };
  }
}
