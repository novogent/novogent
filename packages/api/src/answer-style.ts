import type { answerStyles } from "@novogent/hermes";

import { answerStyleSchema, ANSWER_RULES_MAX, type AnswerStyle } from "./schemas/bots";

/**
 * A stored way of answering as clients see it. A name this version does not know reads as none, and
 * rules past the limit are cut where the Bot's prompt cuts them.
 */
export function answerStyleOf(stored: answerStyles.StoredAnswerStyle): AnswerStyle {
  const { tone, length } = answerStyleSchema.shape;
  return {
    tone: tone.catch(null).parse(stored.tone),
    length: length.catch(null).parse(stored.length),
    rules: stored.rules.trim().slice(0, ANSWER_RULES_MAX),
  };
}

/** A way of answering as the Bot's profile stores it. */
export const storedAnswerStyle = (style: AnswerStyle): answerStyles.StoredAnswerStyle => ({
  tone: style.tone ?? "",
  length: style.length ?? "",
  rules: style.rules,
});
