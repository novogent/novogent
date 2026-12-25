import type { LookoutDepth, LookoutTag } from "../schemas/lookout";

// The side questions the lookout asks a chat's own agent, and how their answers are read. Hermes
// sends each as a side question of the person's (its `/btw` wording), so each opens by saying it
// comes from the lookout. The check writes the note and its first explanation in one answer, so
// opening a note shows it at once; only a plainer or more detailed one is asked for again. Text
// sent to Bots stays English; the note itself is in the person's language.

/** The first line of the check's question; the development model answers a check by it. */
export const CHECK_HEADER = "[Novogent lookout check]";
/** The first line of the question that rewrites an explanation. */
export const EXPLAIN_HEADER = "[Novogent lookout explanation]";

/** Lines of each list the check names; older ones fall off. */
const LIST_MAX = 15;
/** Each listed line is cut to this many characters. */
const LINE_MAX = 300;
/** A note line longer than this is a paragraph, not a note. */
const LEARN_MAX = 400;
const TITLE_MAX = 80;
const EXPLANATION_MAX = 2000;

/** What the check is told about the person it writes for. */
export interface CheckFor {
  name: string;
  /** The language the person reads Novogent in; null leaves it to the language they write in. */
  language: string | null;
  /** What they said they knew already. */
  known: string[];
  /** What was offered to them lately, answered or not. */
  offered: string[];
  /** What they said was not relevant to them. */
  irrelevant: string[];
}

const LANGUAGES: Record<string, string> = { en: "English", tr: "Turkish" };

/** The language a text for the person is written in, as a Bot is told it. */
export function languageOf(code: string | null): string {
  return (code && LANGUAGES[code]) ?? "the language the person has been writing in";
}

function listed(heading: string, lines: string[]): string {
  const kept = lines.slice(0, LIST_MAX).map((line) => `- ${oneLine(line).slice(0, LINE_MAX)}`);
  return kept.length ? `\n\n${heading}\n${kept.join("\n")}` : "";
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** How long an explanation may run, in words after the title: the check's first one, then rewrites. */
const FIRST_WORDS = 100;
const WORDS: Record<LookoutDepth, number> = { simpler: 45, detail: 160 };

/** How an explanation is shaped, the same for the check's first one and every rewrite. */
function explanationRules(name: string, words: number, language: string | null): string {
  return `Explain it for someone who remembers nothing of this conversation and has a minute between other tasks. They can ask the Bot about it in the chat afterwards, so make the basics clear rather than complete.

Shape:
1. A title line: two to six plain words wrapped in ** that state the point as a statement, with nothing else on the line. No question, no teaser, no end punctuation. If the note says "may", the title does not state it as fact.
2. Then the explanation. Open with what the thing is in everyday words, with a tiny example of what it does. Then the consequence in ${name}'s terms (a count, a cost, a wrong number they would have reported) and, last, the one thing they can check or decide, in a sentence.

Rules: at most ${words} words after the title. Plain sentences: for a simple idea two or three sentences beat bullets; use bullets, five at most, only when the idea needs them. Bold at most one short phrase in the explanation, the thing they can do. Introduce any technical name only after its everyday description, in backticks. No terms the Bot coined in this chat, no headings besides the title, no "in summary", no question at the end, no links. Never repeat a secret, a key, a password or personal data. Write the title and the explanation in ${languageOf(language)}.`;
}

/** The question that decides whether a finished piece of work holds one thing worth a note. */
export function checkPrompt(to: CheckFor): string {
  const name = oneLine(to.name) || "the person";
  return `${CHECK_HEADER}
This side question comes from Novogent's lookout, not from ${name}. The lookout reads the work above while ${name} is busy with other things and, rarely, points out the one thing they would be sorry to miss. Its note shows beside the chat, where ${name} glances at it between other tasks with none of this conversation in mind.

Decide whether there is such a thing. Default to nothing: most checks end with nothing to say, and a note that is not worth a busy person's attention makes them ignore the next one.

A point clears the bar only when all of these hold:
- Missing it costs ${name} something concrete: money, time, wasted work, a wrong result, or a worse choice in a decision they are making now.
- The conversation does not already discuss it, and the Bot's reply does not already say it plainly. If ${name} asked about it, it is covered.
- ${name} has not shown, in what they wrote or asked, that they understand it.
- You are confident it is true. Interesting is not important: trivia, plumbing details, file layouts, naming and general advice never clear the bar.

Give it one of two tags:
- heads_up: about the work in this chat: a choice the Bot made on its own, something its reply passed over, or a result that may be off, with a cost soon if ${name} misses it.
- know: how something the work rests on works (a system, a rule, a design), which ${name} should understand because it matters for their work.

Answer in exactly this form and nothing else:
learn: <one or two plain sentences, about 20 words, ending with a period; at most two clauses in a sentence>
tag: <heads_up or know>
explain:
**<title>**
<the explanation>

When nothing clears the bar, answer only:
learn: none

Write the learn line for someone with no context. Name the actual thing (the report, the supplier, the budget), never "this" or "it". Use no term ${name} has not used themselves and none the Bot coined in this chat. Say "the Bot" for what the Bot decided, "you" for what ${name} decided, and "we" when it was both or it is unclear. Never repeat a secret, a key, a password or personal data, and give no links. Write the learn line in ${languageOf(to.language)}; keep the words learn, tag, explain, none, heads_up and know in English.

The explain part is what ${name} reads when they open the note, so the learn line must stand on its own without it. ${explanationRules(name, FIRST_WORDS, to.language)}${listed(`${name} said they already know these; never offer them again:`, to.known)}${listed(`These were offered to ${name} lately; offer none of them again, in these words or others:`, to.offered)}${listed(`${name} said these were not relevant to them; leave out points like them:`, to.irrelevant)}`;
}

/** What the check answered: one note with its explanation, or nothing worth one. */
export type CheckAnswer = {
  learn: string;
  tag: LookoutTag;
  title: string;
  explanation: string;
} | null;

const TAGS: Record<string, LookoutTag> = {
  heads_up: "heads_up",
  "heads up": "heads_up",
  "heads-up": "heads_up",
  know: "know",
};

const NONE = /^none\b/i;
const LINK = /\bhttps?:\/\/|\bwww\./i;

/**
 * The note a check's answer holds, or null for `learn: none` and for anything not in the asked
 * form, an explanation without its title included. A line with a link is refused: the note never
 * carries one the person did not see.
 */
export function readCheck(answer: string): CheckAnswer {
  let learn: string | null = null;
  let tag: LookoutTag | null = null;
  let explained: { title: string; explanation: string } | null = null;
  const lines = answer.split("\n");
  for (const [at, raw] of lines.entries()) {
    const line = raw.replace(/^[\s>*_`]+/, "").trim();
    const field = /^(learn|tag|explain)\s*[:\-–—]\s*(.*)$/i.exec(line);
    if (!field) continue;
    const key = (field[1] ?? "").toLowerCase();
    if (key === "explain") {
      // What follows the label, its own closing bold mark aside, is the title and explanation.
      const after = (field[2] ?? "").replace(/^\*+(?=\s|$)/, "").trim();
      explained = readExplanation([after, ...lines.slice(at + 1)].join("\n"));
      break;
    }
    // Bold and code marks come off; underscores only at the ends, since `heads_up` holds one.
    const value = (field[2] ?? "")
      .replace(/[*`]+/g, "")
      .trim()
      .replace(/^_+|_+$/g, "");
    if (key === "learn" && learn === null) learn = value.replace(/^["'“”‘’]+|["'“”‘’]+$/g, "");
    if (key === "tag" && tag === null)
      tag = TAGS[value.toLowerCase().replace(/[.!]+$/, "")] ?? null;
  }
  if (!learn || NONE.test(learn) || learn.length > LEARN_MAX || LINK.test(learn)) return null;
  if (!explained) return null;
  return {
    learn: /[.!?]["')\]]*$/.test(learn) ? learn : `${learn}.`,
    tag: tag ?? "know",
    ...explained,
  };
}

/** The note and the explanation it showed, for a plainer or more detailed one. */
export interface ExplainOf {
  name: string;
  language: string | null;
  learn: string;
  tag: LookoutTag;
  depth: LookoutDepth;
  /** The explanation the person read. */
  shown: string;
}

const DIRECTIONS: Record<LookoutDepth, (shown: string) => string> = {
  simpler: (shown) =>
    `\n\nThey read this explanation and did not follow it:\n"""\n${shown}\n"""\nDo not repeat it; rewrite it. Say the same more plainly: the single most important point, what the thing is in one clause, then the one consequence and the choice. Shorter sentences, everyday words, no technical terms at all, no symbols or arrows.`,
  detail: (shown) =>
    `\n\nThey read this explanation and asked for more detail:\n"""\n${shown}\n"""\nDo not repeat it; go further. Name the real parts: the actual setting, file, rule or record involved, each introduced in everyday words first and then by its name in backticks, and one edge case that would surprise them. Still for a reader with no context, and still no terms the Bot coined.`,
};

/** The question that rewrites a note's explanation, more plainly or in more detail. */
export function explainPrompt(of: ExplainOf): string {
  const name = oneLine(of.name) || "the person";
  const kind =
    of.tag === "heads_up"
      ? "It is about the work in this chat, so say what the Bot did and what it costs if missed."
      : "It is about how something the work rests on works, so say how it works and why it matters for their work.";
  return `${EXPLAIN_HEADER}
This side question comes from Novogent's lookout, not from ${name}. The lookout showed ${name} this note beside the chat, with an explanation:
"${oneLine(of.learn)}"
${kind}

${explanationRules(name, WORDS[of.depth], of.language)} Answer straight away and output only the title and the explanation.${DIRECTIONS[of.depth](of.shown)}`;
}

/** The title and explanation an answer holds, or null when it is empty or not in the asked form. */
export function readExplanation(answer: string): { title: string; explanation: string } | null {
  const lines = answer.trim().split("\n");
  const first = (lines[0] ?? "").trim();
  const bold = /^#*\s*\*\*(.+?)\*\*\s*$/.exec(first);
  const title = (bold?.[1] ?? "").replace(/[.:]+$/, "").trim();
  const explanation = lines.slice(1).join("\n").trim();
  if (!title || title.length > TITLE_MAX || !explanation) return null;
  if (LINK.test(explanation)) return null;
  return { title, explanation: explanation.slice(0, EXPLANATION_MAX) };
}
