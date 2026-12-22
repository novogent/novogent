import { randomUUID } from "node:crypto";

import {
  submissionAuthor,
  type Ask,
  type AskAnswer,
  type BotConnection,
  type HermesHub,
} from "@novogent/hermes";
import { z } from "zod";

import { askAnswerSchema, askSchema } from "../schemas/chat";
import { topicIdSchema } from "../schemas/topics";
import { BindingError } from "./bindings";
import { chatAuthor } from "./chat-input";

export const askIdSchema = z.string().min(1).max(512);
const identity = {
  handle: z.uuid(),
  topic: topicIdSchema.nullable(),
  approvalId: z.string().min(1).nullable(),
};
const pending = z.strictObject({
  ...identity,
  /** Whose message started the turn that runs now (`person:<user id>`); null when nobody's did. */
  turnBy: z.string().nullable(),
  ask: askSchema.and(z.object({ sessionId: topicIdSchema })),
});

export const answerAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("peek"), askId: askIdSchema }),
  z.strictObject({
    op: z.literal("respond"),
    ...identity,
    askId: askIdSchema,
    sessionId: topicIdSchema,
    answer: askAnswerSchema,
  }),
  z.strictObject({
    op: z.literal("tell"),
    author: chatAuthor.optional(),
    decisionId: z.uuid().optional(),
    topic: topicIdSchema.nullable(),
    text: z.string().min(1).max(100_000),
  }),
  z.strictObject({ op: z.literal("forget"), patterns: z.array(z.string()).min(1) }),
]);

export const answerResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("peek"), pending: pending.nullable() }),
  z.strictObject({ op: z.literal("respond"), answered: z.boolean() }),
  z.strictObject({ op: z.literal("tell") }),
  z.strictObject({ op: z.literal("forget") }),
]);

const allowlistSchema = z.object({ command_allowlist: z.array(z.string()).nullish() });

/** Hermes retains the same Ask object until it closes. A new connection cannot inherit its handle. */
const handles = new WeakMap<Ask, { bot: BotConnection; id: string; used: boolean }>();

export function acceptsAnswer(ask: Ask, answer: AskAnswer): boolean {
  if ("expiresAt" in ask && ask.expiresAt !== undefined && ask.expiresAt <= Date.now())
    return false;
  if (answer.kind === "dismiss") return true;
  if (ask.kind === "approval")
    return answer.kind === "approval" && ask.choices.includes(answer.choice);
  if (ask.kind === "question") return answer.kind === "question";
  return answer.kind === "value";
}

/** An answer is consumed on the host before the gateway can yield or lose the reply. */
export async function executeAnswer(
  hub: HermesHub,
  profile: string,
  action: z.infer<typeof answerAction>,
  operation: string,
): Promise<z.infer<typeof answerResult>> {
  const { op } = action;
  const bot = hub.bot(profile);
  if (op === "forget") {
    const config = await hub.api.request("GET", "/api/config", {
      profile,
      schema: allowlistSchema,
    });
    if (!hub.isCurrent(bot)) throw new BindingError("changed");
    const gone = new Set(action.patterns);
    await hub.api.request("PUT", "/api/config", {
      profile,
      body: {
        config: {
          command_allowlist: (config.command_allowlist ?? []).filter((each) => !gone.has(each)),
        },
      },
      schema: z.object({ ok: z.literal(true) }),
    });
    return { op };
  }
  if (op === "tell") {
    const queued = action.decisionId ? (await bot.open(action.topic)).running : undefined;
    await bot.send(action.text, {
      topic: action.topic,
      onBehalfOf: action.author,
      operation,
      queued,
    });
    return { op };
  }
  const ask = bot.openAsks().find((each) => each.id === action.askId);
  const held = ask && handles.get(ask);
  if (!ask || held?.used || (held && held.bot !== bot)) {
    return op === "peek" ? { op, pending: null } : { op, answered: false };
  }
  const topic = bot.openAsks(null).includes(ask) ? null : ask.sessionId;
  const approvalId = bot.approvalId(ask.id);
  if (op === "peek") {
    const handle = held ?? { bot, id: randomUUID(), used: false };
    handles.set(ask, handle);
    const turnBy = submissionAuthor(await bot.runningSubmission(topic ?? ask.sessionId));
    return { op, pending: { handle: handle.id, topic, approvalId, turnBy, ask } };
  }
  if (
    !held ||
    held.id !== action.handle ||
    ask.sessionId !== action.sessionId ||
    topic !== action.topic ||
    approvalId !== action.approvalId ||
    !acceptsAnswer(ask, action.answer)
  )
    return { op, answered: false };
  held.used = true;
  return { op, answered: await bot.respond(ask.id, action.answer) };
}
