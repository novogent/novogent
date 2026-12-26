import { z } from "zod";

import { newSkillNameSchema, skillNameSchema, skillSavedSchema } from "./abilities.ts";
import { botIdSchema } from "./bots.ts";
import { folderPathSchema } from "./files.ts";
import { factUntilSchema, learnedFactTextSchema, memoryKeySchema } from "./memory.ts";
import { RULE_CHARS, ruleInputSchema, ruleScopeSchema, ruleTextSchema } from "./rules.ts";

// What a person hands a Bot to learn from, and what the Bot takes from it: a method becomes a
// skill, a fact goes to memory, and a statement about how work is done is a rule that waits for the
// person's tick.

/** The ten files a message takes, a page, a text and the work in the chat. */
export const LESSON_SOURCES_MAX = 13;
/** The rules one lesson may propose, so that a manual does not bury the person. */
export const LESSON_RULES_MAX = 10;
/** What a Bot may ask about a recording. */
export const LESSON_QUESTIONS_MAX = 3;
export const LESSON_NOTE_MAX = 500;
/** The longest text pasted as a source, which also fits one message to a Bot. */
export const LESSON_TEXT_MAX = 90_000;
/** A Bot finds a lesson it has not finished for this long. */
export const LESSON_OPEN_MS = 24 * 60 * 60 * 1000;

export const lessonIdSchema = z.string().regex(/^lesson-[0-9a-f]{16}$/);
const itemId = z.string().regex(/^taken-[0-9a-f]{16}$/);

/** `work`: what the person and the Bot did last in the conversation itself. */
export const LESSON_SOURCES = ["file", "recording", "page", "text", "work"] as const;

export const lessonSourceSchema = z.object({
  kind: z.enum(LESSON_SOURCES),
  /** The file's name or the page's site; empty for a text and for work. */
  name: z.string().max(200),
  /** Where the file is in the working folder; null when it is not there. */
  path: folderPathSchema.nullable(),
  url: z.string().max(2000).nullable(),
  /** The file as it was read, so a later change shows. */
  version: z.object({ at: z.number(), size: z.number() }).nullable(),
  /** A recording that was deleted once its skill was saved. */
  gone: z.boolean(),
});
export type LessonSource = z.infer<typeof lessonSourceSchema>;

export const startLessonInputSchema = z.object({
  botId: botIdSchema,
  topic: z.string().max(200).nullable().default(null),
  /** What matters in it, in the person's words. */
  note: z.string().trim().max(LESSON_NOTE_MAX).default(""),
  /** Keeps a recording after its skill is saved. Read again, an earlier lesson's choice holds. */
  keepRecording: z.boolean().default(false),
  /** The lesson an earlier try made whose message did not go out; this one takes its place. */
  retryOf: lessonIdSchema.optional(),
  from: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("new"),
      sources: z
        .array(
          z.discriminatedUnion("kind", [
            /** `ref` is what `bots.upload` answered for this chat. */
            z.object({
              kind: z.literal("file"),
              name: z.string().min(1).max(200),
              ref: z.string(),
            }),
            z.object({
              kind: z.literal("page"),
              url: z.url({ protocol: /^https?$/ }).max(2000),
            }),
            z.object({ kind: z.literal("text") }),
            z.object({ kind: z.literal("work") }),
          ]),
        )
        .min(1)
        .max(LESSON_SOURCES_MAX),
    }),
    /** Reads the files and pages of an earlier lesson of the person's again. */
    z.object({ kind: z.literal("again"), lesson: lessonIdSchema }),
  ]),
});

const where = {
  /** The place of the source in the lesson's list, from 0. */
  source: z
    .int()
    .min(0)
    .max(LESSON_SOURCES_MAX - 1),
  /** Where in it: "page 4", "chapter Returns", "2:10". */
  place: z.string().trim().min(1).max(120).optional(),
};
/** The sentence of the source it comes from, word for word. */
const quote = z.string().trim().min(1).max(300);

export const lessonRuleSchema = z.object({
  title: ruleTextSchema.shape.title,
  readWhen: ruleTextSchema.shape.readWhen.default(null),
  text: ruleTextSchema.shape.text.max(RULE_CHARS.person),
});
export type LessonRule = z.infer<typeof lessonRuleSchema>;

export const keepLessonInputSchema = z.object({
  lesson: lessonIdSchema,
  items: z
    .array(
      z.discriminatedUnion("kind", [
        /** With `version`, the change of a skill you have; without it, a new one. */
        z.object({
          kind: z.literal("skill"),
          name: z.union([newSkillNameSchema, skillNameSchema]),
          ...skillSavedSchema.shape,
          version: skillSavedSchema.shape.version.optional(),
          ...where,
          quote,
        }),
        /** Into the person's own memory unless `memory` names another one they may write. */
        z.object({
          kind: z.literal("fact"),
          text: learnedFactTextSchema,
          until: factUntilSchema.optional(),
          memory: memoryKeySchema.optional(),
          ...where,
        }),
        z.object({ kind: z.literal("rule"), ...lessonRuleSchema.shape, ...where, quote }),
      ]),
    )
    .min(1)
    .max(30),
});

/** Why something was not kept. */
export const LESSON_REFUSALS = [
  "secret",
  "rights",
  "memory",
  "rules",
  "taken",
  "changed",
  "again",
  "refused",
  "source",
  "failed",
] as const;
export type LessonRefusal = (typeof LESSON_REFUSALS)[number];

export const lessonKeptSchema = z.object({
  kept: z.number(),
  /** What was not kept, by its place in `items`, and what to do about it. */
  refused: z.array(
    z.object({ index: z.number(), why: z.enum(LESSON_REFUSALS), message: z.string() }),
  ),
});

export const LESSON_LEFT = ["unreadable", "signIn", "secret", "unclear", "other"] as const;
export const lessonLeftSchema = z.object({
  /** The file, the page or the part, never a secret itself. */
  what: z.string().trim().min(1).max(200),
  why: z.enum(LESSON_LEFT),
});
export type LessonLeft = z.infer<typeof lessonLeftSchema>;

export const lessonQuestionSchema = z.string().trim().min(1).max(300);
export const finishLessonInputSchema = z.object({
  lesson: lessonIdSchema,
  /** What you could not read, left out or did not understand. */
  leftOut: z.array(lessonLeftSchema).max(20).default([]),
  /** What only the person knows, for a recording. */
  questions: z.array(lessonQuestionSchema).max(LESSON_QUESTIONS_MAX).default([]),
});

/** What a Bot reads of a lesson that waits for it. */
export const openLessonSchema = z.object({
  id: lessonIdSchema,
  startedAt: z.number(),
  note: z.string().nullable(),
  sources: z.array(lessonSourceSchema.pick({ kind: true, name: true, path: true, url: true })),
  /** Skills an earlier lesson made from the same sources, to change rather than write again. */
  skills: z.array(z.string()),
});

export const lessonItemSchema = z.object({
  id: itemId,
  kind: z.enum(["skill", "fact", "rule"]),
  /** The skill's name, the rule's title or the fact's words; null for a fact forgotten since. */
  title: z.string().nullable(),
  /** The rule's text. */
  text: z.string().nullable(),
  readWhen: z.string().nullable(),
  source: z.number(),
  place: z.string().nullable(),
  quote: z.string().nullable(),
  /** The Bot had the skill before, and the lesson changed it. */
  changed: z.boolean(),
  state: z.enum(["saved", "waits", "undone"]),
});
export type LessonItem = z.infer<typeof lessonItemSchema>;

export const lessonSchema = z.object({
  id: lessonIdSchema,
  botId: botIdSchema,
  sources: z.array(lessonSourceSchema.omit({ path: true, version: true })),
  items: z.array(lessonItemSchema),
  leftOut: z.array(lessonLeftSchema),
  questions: z.array(lessonQuestionSchema),
  finished: z.boolean(),
  /** What became of a recording; null without one. */
  recording: z.enum(["kept", "deleted", "left"]).nullable(),
});
export type Lesson = z.infer<typeof lessonSchema>;

export const lessonInputSchema = z.object({ lesson: lessonIdSchema });
export const lessonItemInputSchema = z.object({ item: itemId });

/** A line of a changed text: left, taken out or added. */
export const changedLineSchema = z.object({
  is: z.enum(["same", "added", "removed"]),
  text: z.string(),
});
export const lessonDifferenceSchema = z.object({
  lines: z.array(changedLineSchema),
  /** The files beside the skill's text the lesson wrote or removed. */
  files: z.array(z.string()),
});

export const acceptLessonRulesInputSchema = z.object({
  lesson: lessonIdSchema,
  items: z.array(itemId).min(1).max(LESSON_RULES_MAX),
  scope: ruleScopeSchema.exclude(["team"]).default("person"),
});
export const acceptedLessonRulesSchema = z.object({
  accepted: z.number(),
  /** Those that wait still, and why the first of them does. */
  left: z.number(),
  why: z.enum(["full", "rights", "failed"]).nullable(),
});

export const taughtInputSchema = z.union([
  z.object({ botId: botIdSchema, skill: skillNameSchema }),
  z.object({ rule: ruleInputSchema.shape.id }),
]);
/** Where a skill or a rule comes from. */
export const taughtSchema = z.object({
  lesson: lessonIdSchema,
  botId: botIdSchema,
  at: z.number(),
  sources: z.array(lessonSourceSchema.pick({ kind: true, name: true, url: true })),
  quote: z.string().nullable(),
  /** A file of it is not what it was when the Bot read it. */
  changedSince: z.boolean(),
  /** The caller handed it over, and a file or a page of it can be read again. */
  again: z.boolean(),
});
export type Taught = z.infer<typeof taughtSchema>;
