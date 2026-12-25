import { promptOf, type MessageAction } from "./message-actions";
import { randomUUID } from "node:crypto";

import { BindingError } from "./bindings";
import { executeChat, type ChatAction, type ChatResult } from "./chat-actions";
import type { TurnComputer } from "../devices/desk";
import type { CompanySource } from "./installations";
import { locateProfile } from "./profile-dispatch";
import { isQuiet, markBack } from "./quiet-marks";

const operations = new WeakMap<CompanySource["db"], Map<string, string>>();
function operationFor(db: CompanySource["db"], binding: string, request: ChatAction) {
  if (request.kind === "answer" && request.action.op === "tell" && request.action.decisionId)
    return request.action.decisionId;
  const prompt = request.kind === "message" ? promptOf(request.action) : null;
  if (!prompt?.clientId) return randomUUID();
  const operationIds = operations.get(db) ?? new Map<string, string>();
  operations.set(db, operationIds);
  const key = JSON.stringify([
    binding,
    prompt.topic ?? null,
    prompt.author.id,
    prompt.clientId,
    request.action.op,
    "id" in prompt ? prompt.id : null,
  ]);
  const saved = operationIds.get(key);
  if (saved) return saved;
  const operation = randomUUID();
  operationIds.set(key, operation);
  if (operationIds.size > 4096) {
    const oldest = operationIds.keys().next();
    if (!oldest.done) operationIds.delete(oldest.value);
  }
  return operation;
}

export async function runMessage(
  source: CompanySource,
  id: string,
  action: MessageAction,
  computer?: TurnComputer | null,
) {
  const target = await locateProfile(source, id);
  const topic = promptOf(action)?.topic;
  if (topic) await openAgain(target, id, topic).catch(() => undefined);
  const reply = await runChatAt(target, { kind: "message", action }, undefined, computer);
  if (reply.kind !== "message") throw new BindingError("mismatch");
  return reply.result;
}

/** A message in a topic archived for being quiet brings the topic back; it goes either way. */
async function openAgain(
  target: Awaited<ReturnType<typeof locateProfile>>,
  botId: string,
  topic: string,
): Promise<void> {
  if (!(await isQuiet(target.db, { botId, topic }))) return;
  await runChatAt(target, { kind: "topic", action: { op: "archive", topic, archived: false } });
  await markBack(target.db, { botId, topic });
}

export async function runChat(
  source: CompanySource,
  id: string,
  request: ChatAction,
  signal?: AbortSignal,
) {
  return runChatAt(await locateProfile(source, id), request, signal);
}
export async function runChatAt(
  target: Awaited<ReturnType<typeof locateProfile>>,
  request: ChatAction,
  signal?: AbortSignal,
  /** Only for a Bot on the workspace's own Hermes; a paired machine is told nothing of it. */
  computer?: TurnComputer | null,
): Promise<ChatResult & { installationId: string }> {
  signal?.throwIfAborted();
  const operation = operationFor(target.db, target.bot.bindingId, request);
  const reply =
    target.kind === "remote"
      ? await target.home.chat(target.bot, request, operation, signal)
      : await executeChat(
          target.hub,
          target.bot.profile.name,
          request,
          operation,
          target.bot.bindingId,
          computer,
        );
  if (reply.kind !== request.kind || reply.result.op !== request.action.op)
    throw new BindingError("mismatch");
  await target.verify();
  return { ...reply, installationId: target.bot.installationId };
}
