import { z } from "zod";

import { newSkillNameSchema, skillWrittenSchema } from "./abilities.ts";
import { botIdSchema } from "./bots.ts";
import { learnedFactTextSchema } from "./memory.ts";
import { instructionSchema, routineIdSchema, routineNameSchema, whenSchema } from "./routines.ts";
import { ruleTextSchema } from "./rules.ts";

// What a person brings from another assistant: its answer to one question, read into lines of four
// kinds. Nothing is remembered, followed or run before the person ticks it.

/** One import's most lines, as each fact is a write of its own. */
export const BROUGHT_LINES_MAX = 200;
/** The longest text taken in, which also fits one message to a Bot. */
export const BROUGHT_TEXT_MAX = 90_000;
/** A draft a Bot sorted is dropped after this long. */
export const BROUGHT_DRAFT_MS = 7 * 24 * 60 * 60 * 1000;

export const broughtLineSchema = z.discriminatedUnion("kind", [
  /** Something about the person, their work or their people. */
  z.object({ kind: z.literal("fact"), text: learnedFactTextSchema }),
  /** How they want work done or be answered. */
  z.object({ kind: z.literal("style"), text: z.string().trim().min(1).max(1000) }),
  /** The steps of one job. */
  z.object({
    kind: z.literal("skill"),
    name: newSkillNameSchema,
    description: skillWrittenSchema.shape.description,
    body: skillWrittenSchema.shape.body,
  }),
  /** Work that comes back; it is kept as a routine that is off. */
  z.object({
    kind: z.literal("routine"),
    name: routineNameSchema,
    when: whenSchema,
    instruction: instructionSchema,
  }),
]);
export type BroughtLine = z.infer<typeof broughtLineSchema>;

const linesSchema = z.array(broughtLineSchema).min(1).max(BROUGHT_LINES_MAX);

/** How many of each an import added. */
export const broughtCountsSchema = z.object({
  facts: z.number(),
  styles: z.number(),
  skills: z.number(),
  routines: z.number(),
});
export type BroughtCounts = z.infer<typeof broughtCountsSchema>;

/** One thing an import added, by what takes it back; `bringOverKept` stores these. */
export const keptPartSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("fact"), change: z.string() }),
  z.object({
    kind: z.literal("rule"),
    id: z.string(),
    updatedAt: z.number(),
    of: z.enum(["facts", "styles"]),
    count: z.number(),
  }),
  z.object({ kind: z.literal("skill"), botId: botIdSchema, undo: z.string() }),
  z.object({ kind: z.literal("routine"), botId: botIdSchema, routineId: routineIdSchema }),
]);
export type KeptPart = z.infer<typeof keptPartSchema>;

export const bringOverStateSchema = z.object({
  /** What a Bot sorted for the person, and which one, while they may see it. */
  draft: z
    .object({ botId: botIdSchema.nullable(), lines: z.array(broughtLineSchema), at: z.number() })
    .nullable(),
  /** The newest import, which one press takes back. */
  last: z.object({ at: z.number(), counts: broughtCountsSchema }).nullable(),
});

const texts = z.array(z.string().max(2000)).max(BROUGHT_LINES_MAX);
export const broughtKnownInputSchema = z.object({ facts: texts, styles: texts });
/** For each text, what is remembered already that says the same or something close; else null. */
export const broughtKnownSchema = z.object({
  facts: z.array(z.string().nullable()),
  styles: z.array(z.string().nullable()),
});

const ruleName = ruleTextSchema.shape.title;

export const keepBroughtInputSchema = z.object({
  lines: linesSchema,
  /** The Bot the skills and routines go to; needed only with one of them. */
  botId: botIdSchema.optional(),
  /** What the person's rules are called, in their language. */
  names: z.object({
    styles: ruleName,
    /** The guide that holds the facts while the company's memory is off, and when to read it. */
    facts: ruleName,
    factsWhen: ruleTextSchema.shape.readWhen.unwrap(),
  }),
  /** The rest of an import that kept a part already, so one undo takes back both. */
  more: z.boolean().default(false),
  /** When the Bot's draft these lines came from was made; it goes once none of them is left. */
  draft: z.number().optional(),
});

/** Why a line was not kept. */
export const BROUGHT_LEFT = ["memory", "full", "taken", "rights", "refused", "failed"] as const;
export const broughtKeptSchema = z.object({
  counts: broughtCountsSchema,
  left: z.array(z.object({ index: z.number(), why: z.enum(BROUGHT_LEFT) })),
});
export type BroughtLeft = (typeof BROUGHT_LEFT)[number];

export const sortBroughtInputSchema = z.object({ lines: linesSchema });

/** One line as another says it: case, spaces, a list's mark and the last full stop aside. */
export const plainLine = (text: string): string =>
  text
    .toLowerCase()
    .replace(/^\s*[-*•]\s*/, "")
    .replace(/[\s.]+$/, "")
    .replace(/\s+/g, " ")
    .trim();

const MASK = "•••";
/** A value after its name: "password: x", "PIN is 1234". Only one with a digit or a sign counts. */
const NAMED =
  /((?<!\p{L})(?:(?:password|passcode|passphrase|api[ _-]?key|parola|şifre)\p{L}{0,6}|(?:secret|token|pin)(?!\p{L}))\s*(?:is|:|=)?\s*["'`]?)((?=\S*[\d!@#$%^&*])[^\s"'`]{4,})/giu;
const PRIVATE_KEY = /-----BEGIN [A-Z ]+-----[\s\S]*?(?:-----END [A-Z ]+-----|$)/g;
const PREFIXED =
  /\b(?:(?:sk|pk|rk|ghp|gho|ghs|github_pat|glpat|xox[abprs]|hf|npm|shpat)[-_][\w-]{10,}|(?:AKIA|AIza|ya29\.|eyJ)[\w.-]{12,})/g;
/** A long run of mixed characters, unless it is part of an address. */
const RANDOM = /(^|[^\w/=.-])((?=[\w-]*\d)(?=[\w-]*[a-z])(?=[\w-]*[A-Z])[\w-]{24,})/g;
const CARD = /(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g;

/** The check digit every payment card number carries. */
function isCardNumber(text: string): boolean {
  let sum = 0;
  [...text.replace(/\D/g, "")].reverse().forEach((digit, index) => {
    const value = Number(digit) * (index % 2 === 1 ? 2 : 1);
    sum += value > 9 ? value - 9 : value;
  });
  return sum % 10 === 0;
}

/** The text with everything that looks like a key, a password or a card number covered. */
export const maskSecrets = (text: string): string =>
  text
    .replace(PRIVATE_KEY, MASK)
    .replace(PREFIXED, MASK)
    .replace(NAMED, `$1${MASK}`)
    .replace(RANDOM, `$1${MASK}`)
    .replace(CARD, (found) => (isCardNumber(found) ? MASK : found));

/** Every text of a line, as one. */
export const textOfLine = (line: BroughtLine): string =>
  line.kind === "skill"
    ? `${line.name}\n${line.description}\n${line.body}`
    : line.kind === "routine"
      ? `${line.name}\n${line.instruction}`
      : line.text;

/** Whether a line holds what looks like a key, a password or a card number. */
export const hidesSecret = (line: BroughtLine): boolean => {
  const text = textOfLine(line);
  return maskSecrets(text) !== text;
};
