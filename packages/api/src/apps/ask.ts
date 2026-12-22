import type { Database } from "@novogent/db";

import { runAppAskAction } from "../company/ability-dispatch";
import { budgetDesk } from "../company/budget";
import type { CompanySource } from "../company/installations";
import { companyHold } from "../company/meter";
import { viewDataProblem } from "../schemas/views";
import { countAsk, settleAsk, type Asking } from "./ask-limits";

/** Why a page's question was not answered, with words its Bot can act on. */
export class AskRefused extends Error {
  override name = "AskRefused";
  constructor(
    readonly reason: "limit" | "held" | "unavailable" | "answer",
    message: string,
  ) {
    super(message);
  }
}

/**
 * Questions one person runs at once in an app. A day's limit is read before a call and its cost is
 * known after, so this bounds what can go past the limit.
 */
const AT_ONCE = 2;
const running = new WeakMap<Database, Map<string, number>>();

const LIMITS = {
  person: "This person used up what the app may spend for them today. It starts again tomorrow.",
  everywhere:
    "This person used up what all apps together may spend for them today. It starts again tomorrow.",
  app: "The app used up what it may spend today. It starts again tomorrow.",
} as const;
const FAILURES = {
  signedOut: "The Bot's model answers only in its chat, or Hermes has no sign-in for it.",
  busy: "The Bot's model service takes no more calls now. Try again later.",
  failed: "The Bot's model service did not answer.",
} as const;

/** Asks the model of the app's Bot, within the app's daily limits, and counts what the call used. */
export async function askModel(
  source: CompanySource,
  asking: Asking,
  question: { title: string; prompt: string; schema?: Record<string, unknown> },
): Promise<{ text: string; data?: unknown }> {
  const { db } = source;
  if ((await companyHold(db)) || !(await budgetDesk(source).canStart(asking.bot)))
    throw new AskRefused("held", "The company or the app's Bot is paused or over its budget.");
  const mine = running.get(db) ?? new Map<string, number>();
  running.set(db, mine);
  const key = `${asking.app}/${asking.userId}`;
  const now = mine.get(key) ?? 0;
  if (now >= AT_ONCE)
    throw new AskRefused("limit", `At most ${AT_ONCE} questions at once. Wait for an answer.`);
  mine.set(key, now + 1);
  try {
    const countedAt = Date.now();
    const over = await countAsk(db, asking, countedAt);
    if (over) throw new AskRefused("limit", LIMITS[over]);
    const result = await runAppAskAction(source, asking.bot, { op: "ask", ...question });
    if (!result.ok) throw new AskRefused("unavailable", FAILURES[result.reason]);
    const { text, cut, service, model, usage } = result.answer;
    await settleAsk(
      db,
      asking,
      {
        service,
        model,
        inputTokens: usage.input_tokens,
        outputTokens: usage.output_tokens,
        cacheReadTokens: usage.cache_read_tokens,
        reasoningTokens: usage.reasoning_tokens,
        cost: usage.cost_usd ?? 0,
      },
      countedAt,
    );
    if (!text.trim())
      throw new AskRefused("answer", cut ? "The answer was too long." : "The answer was empty.");
    return question.schema ? { text, data: parsed(question.schema, text) } : { text };
  } finally {
    const left = (mine.get(key) ?? 1) - 1;
    if (left > 0) mine.set(key, left);
    else mine.delete(key);
  }
}

function parsed(schema: Record<string, unknown>, text: string): unknown {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new AskRefused("answer", "The answer was not JSON.");
  }
  const problem = viewDataProblem(schema, data);
  if (problem) throw new AskRefused("answer", `The answer does not meet the schema: ${problem}`);
  return data;
}
