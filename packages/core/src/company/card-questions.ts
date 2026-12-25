import type { AskQuestion } from "@novogent/api/schemas/chat";

// A Bot that blocks a task on a person may put questions with choices in the block's reason, which
// Hermes keeps as plain text:
//
//   The page is ready except for two things.
//   1. Which header colour?
//   - Blue (recommended)
//   - Green
//
// Whoever cannot show a form still reads the same words, so anything else in the reason stays text
// and never costs the person the question.

const QUESTIONS_MAX = 4;
const CHOICES_MIN = 2;
const CHOICES_MAX = 6;

const NUMBERED = /^\s{0,3}(\d)[.)]\s+(\S.*)$/;
const CHOICE = /^\s{0,8}[-*•]\s+(\S.*)$/;
/** A question ends with its mark, in any script the people here write. */
const ASKS = /[?？؟]\**$/;
const RECOMMENDED = /\s*[([]recommended[)\]]\s*$/i;

export interface CardQuestions {
  /** What the Bot wrote around the questions, or null for nothing. */
  intro: string | null;
  questions: AskQuestion[];
}

/** The questions a blocked task's reason asks, or null when it is only text. */
export function cardQuestions(reason: string | null): CardQuestions | null {
  if (!reason) return null;
  const around: string[] = [];
  const questions: AskQuestion[] = [];
  for (const line of reason.split("\n")) {
    const numbered = NUMBERED.exec(line);
    const text = numbered?.[2]?.trim();
    if (text && Number(numbered?.[1]) === questions.length + 1 && ASKS.test(text)) {
      questions.push({ id: `q${questions.length + 1}`, text, choices: [], multiple: false });
      continue;
    }
    const open = questions.at(-1);
    const choice = CHOICE.exec(line)?.[1]?.trim();
    if (!open || !choice) {
      around.push(line);
      continue;
    }
    const words = choice.replace(RECOMMENDED, "");
    if (!words || open.choices.includes(words)) return null;
    if (words !== choice && open.recommended === undefined) open.recommended = open.choices.length;
    open.choices.push(words);
  }
  if (questions.length === 0 || questions.length > QUESTIONS_MAX) return null;
  if (questions.some(({ choices }) => choices.length < CHOICES_MIN || choices.length > CHOICES_MAX))
    return null;
  return { intro: around.join("\n").trim() || null, questions };
}

/** The answers as the Bot reads them on the task: each question with what the person chose. */
export const answeredCard = (
  questions: readonly AskQuestion[],
  answers: Readonly<Record<string, string>>,
): string =>
  questions
    .map(({ id, text }, index) => `${index + 1}. ${text}\n${(answers[id] ?? "").trim()}`)
    .join("\n\n");
