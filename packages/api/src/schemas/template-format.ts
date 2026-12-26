import { languages } from "@novogent/i18n/languages";
import { z } from "zod";

import {
  answerStyleSchema,
  BOT_NAME_MAX,
  BOT_ROLE_MAX,
  BOT_SOUL_MAX,
  newProfileNameSchema,
  profileNameSchema,
  templateLookSchema,
} from "./bots.ts";
import {
  adviceSchema,
  budgetLimitSchema,
  goalNumberSchema,
  goalTitleSchema,
  goalUnitSchema,
  MEMBER_KEEPS_MAX,
  sourceFileSchema,
  warnPercentSchema,
} from "./company.ts";
import { GROUP_MAX_MEMBERS, GROUP_MIN_MEMBERS, GROUP_NAME_MAX } from "./groups.ts";
import {
  instructionSchema,
  routineCheckSchema,
  routineNameSchema,
  routineResultSchema,
  whenSchema,
} from "./routines.ts";
import { STARTERS_MAX, startersSchema } from "./starters.ts";
import { VIEW_TITLE_MAX, VIEW_USE_MAX, viewNameSchema, viewSchemaSchema } from "./views.ts";

// The template format (templates/README.md): what a folder's template.json holds once its `t:` texts
// are read in a language. A company's draft has the same shape with the texts written out, so one
// reader, one check and one engine serve both.

/** The format this version of Novogent reads; a template of a newer one stays hidden. */
export const TEMPLATE_FORMAT = 1;

/** A part's name inside a template: lower case words joined by dashes. */
export const templateSlugSchema = z
  .string()
  .regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, "Lower case words joined by dashes")
  .max(32);
export const templateVersionSchema = z.string().regex(/^\d+\.\d+\.\d+$/, "A version, 1.0.0");
/** A role a Bot starts from, at the version it was written against: `sales@1.0.0`. */
export const roleRefSchema = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,31}@\d+\.\d+\.\d+$/, "A role and its version, sales@1.0.0");

/** A language Novogent ships; a template carries its own text in the source ones at least. */
export const templateLanguageSchema = z.enum(languages);
export type TemplateLanguage = z.infer<typeof templateLanguageSchema>;

const line = (max: number) => z.string().trim().min(1).max(max);

const head = {
  format: z.literal(TEMPLATE_FORMAT),
  publisher: templateSlugSchema,
  id: templateSlugSchema,
  version: templateVersionSchema,
  /** The oldest Novogent that can install it. */
  needs: templateVersionSchema,
  title: line(60),
  promise: line(160),
};

/**
 * What the main Bot does with a part when it adapts a template: `keep` it as written, `adapt` it to
 * an answer, or leave it out (`optional`) when the company does not need it.
 */
export const partMarkSchema = z.enum(["keep", "adapt", "optional"]);
export type PartMark = z.infer<typeof partMarkSchema>;

const marks = {
  mark: partMarkSchema.default("keep"),
  /** Why the part is there, so what is lost without it. */
  why: line(400),
  /** The questions whose answers change it. */
  by: z.array(templateSlugSchema).max(8).default([]),
};

const keepsSchema = z
  .array(line(200))
  .max(12)
  .refine((keeps) => keeps.join("\n").length <= MEMBER_KEEPS_MAX, {
    message: `At most ${MEMBER_KEEPS_MAX} characters together`,
  });

const toolName = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, "A tool as abilities.tools names it");
/** The tools a job turns on or off; every other one stays as a new Bot has it. */
const toolsSchema = z.strictObject({
  on: z.array(toolName).max(30).default([]),
  off: z.array(toolName).max(30).default([]),
});

/** An account, key or sign-in only a person gives, and what the Bot does with it. */
export const templateAccountSchema = z.strictObject({
  id: templateSlugSchema,
  name: line(60),
  use: line(160),
});
export type TemplateAccount = z.infer<typeof templateAccountSchema>;

const firstTaskSchema = z.strictObject({ title: line(120), body: line(4000) });

const answersSchema = answerStyleSchema.partial();
const hueSchema = z.number().int().min(0).max(359);

const routineParts = {
  id: templateSlugSchema,
  name: routineNameSchema,
  when: whenSchema,
  result: routineResultSchema.default("card"),
  instruction: instructionSchema,
  check: routineCheckSchema.optional(),
};

/** A role: one ready-made Bot, with everything its job needs. */
export const roleManifestSchema = z.strictObject({
  ...head,
  kind: z.literal("role"),
  /** Whether a person may pick it for a new Bot; the main Bot's own role is never offered. */
  offered: z.boolean().default(true),
  /** What the Bot is for, which its instructions open with. */
  purpose: line(BOT_ROLE_MAX),
  names: z.array(line(BOT_NAME_MAX)).min(1).max(6),
  hue: hueSchema,
  look: templateLookSchema,
  answers: answersSchema,
  /** The ways to start a chat with it, in the person's language wherever the Bot's own are not set. */
  starters: startersSchema.length(STARTERS_MAX),
  keeps: keepsSchema,
  tools: toolsSchema.default({ on: [], off: [] }),
  skills: z.array(templateSlugSchema).max(12).default([]),
  views: z.array(viewNameSchema).max(8).default([]),
  accounts: z.array(templateAccountSchema).max(8).default([]),
  routines: z
    .array(z.strictObject({ ...routineParts, why: line(400) }))
    .max(12)
    .default([]),
  firstTask: firstTaskSchema.optional(),
});
export type RoleManifest = z.infer<typeof roleManifestSchema>;

/** The main Bot's id inside a plan; it stands for whichever profile leads the company. */
export const PLAN_MAIN = "main";
/** Whom a plan's Bot reports to: another Bot of it, the main Bot, or the owner who applies it. */
export const PLAN_OWNER = "owner";
/** The id of a plan that starts from no template. */
export const OWN_PLAN = "own-plan";

const planBotId = newProfileNameSchema.refine((id) => id !== PLAN_MAIN && id !== PLAN_OWNER, {
  message: "main and owner already stand for the main Bot and the owner",
});
const planMember = profileNameSchema;

/**
 * A Bot of a company template. A field left out comes from its role; the instructions are the file
 * `bots/<id>.md`, or the role's when there is none.
 */
export const companyBotSchema = z.strictObject({
  id: planBotId,
  role: roleRefSchema.nullable(),
  /** `now`: part of the starting team. `later`: added when `when` becomes true. */
  start: z.enum(["now", "later"]),
  /** For a Bot added later: the fact that says it is time, which the monthly review looks for. */
  when: line(300).optional(),
  ...marks,
  name: line(BOT_NAME_MAX).optional(),
  purpose: line(BOT_ROLE_MAX).optional(),
  hue: hueSchema.optional(),
  look: templateLookSchema.optional(),
  answers: answersSchema.optional(),
  /** For a Bot whose job its role's starters do not fit, or one without a role. */
  starters: startersSchema.optional(),
  reportsTo: planMember.default(PLAN_MAIN),
  keeps: keepsSchema.optional(),
  tools: toolsSchema.optional(),
  skills: z.array(templateSlugSchema).max(12).optional(),
  accounts: z.array(templateAccountSchema).max(8).optional(),
  firstTask: firstTaskSchema.optional(),
});

/** A company: its team, goals, rules and routines, with what the main Bot adapts and why. */
export const companyManifestSchema = z.strictObject({
  ...head,
  kind: z.literal("company"),
  /** The language a draft is written in; a template has its texts in every language instead. */
  language: templateLanguageSchema.optional(),
  /**
   * The purpose of this workspace, shared with every Bot. A draft supplies it.
   */
  company: line(200).optional(),
  /** The company this fits, so the main Bot can choose between templates. */
  fits: line(300),
  /** What the main Bot asks the owner before it adapts the template. */
  questions: z
    .array(z.strictObject({ id: templateSlugSchema, ask: line(300), changes: line(400) }))
    .max(8),
  main: z.strictObject({ keeps: keepsSchema }),
  bots: z.array(companyBotSchema).max(40),
  goals: z
    .array(
      z.strictObject({
        id: templateSlugSchema,
        title: goalTitleSchema,
        target: goalNumberSchema,
        unit: goalUnitSchema,
        /** Which way of the target is good; left out, the Bot that reports it asks. */
        kind: z.enum(["atLeast", "atMost"]).optional(),
        sourceFile: sourceFileSchema,
        /** The routine that reads and reports the number. */
        reportedBy: templateSlugSchema,
        projects: z.array(goalTitleSchema).max(20).default([]),
        ...marks,
      }),
    )
    .max(12),
  /** What changes in the operating policy; whatever is left out stays as the company has it. */
  policy: z.strictObject({
    act: line(300).optional(),
    record: line(300).optional(),
    spendLimitCents: z.number().int().min(0).max(100_000_000).optional(),
    holdSends: z.boolean().optional(),
    advice: adviceSchema.optional(),
    reviewBot: planMember.optional(),
    /** Decisions only a person makes here, added to the closed list. */
    closedList: z.array(line(200)).max(12).default([]),
    ...marks,
  }),
  budgets: z
    .array(
      z.strictObject({
        /** The company's budget, one Bot's, or the team a Bot leads. */
        of: z.enum(["company", "bot", "team"]),
        bot: planMember.optional(),
        limitCents: budgetLimitSchema,
        warnPercent: warnPercentSchema,
      }),
    )
    .max(40)
    .default([]),
  routines: z
    .array(
      z.strictObject({
        ...routineParts,
        bot: planMember,
        /** The Bot that runs it until its own Bot is added. */
        until: planMember.optional(),
        ...marks,
      }),
    )
    .max(60),
  /** Know-how several Bots need, or that belongs to this company; a role's own comes with its Bot. */
  skills: z
    .array(z.strictObject({ name: templateSlugSchema, bots: z.array(planMember).min(1), ...marks }))
    .max(30)
    .default([]),
  views: z
    .array(z.strictObject({ id: viewNameSchema, ...marks }))
    .max(12)
    .default([]),
  groups: z
    .array(
      z.strictObject({
        name: line(GROUP_NAME_MAX),
        bots: z.array(planMember).min(GROUP_MIN_MEMBERS).max(GROUP_MAX_MEMBERS),
      }),
    )
    .max(12)
    .default([]),
  /** Why a part differs from the template, by the part's name (`bots.seo`), as the owner reads it. */
  reasons: z.record(z.string().max(80), line(400)).default({}),
});
export type CompanyManifest = z.infer<typeof companyManifestSchema>;

/** A ready view; its page is `page.html`, with `{{key}}` where the folder's own words go. */
export const viewManifestSchema = z.strictObject({
  ...head,
  kind: z.literal("view"),
  title: line(VIEW_TITLE_MAX),
  use: line(VIEW_USE_MAX),
  schema: viewSchemaSchema,
  sample: z.unknown(),
});
export type ViewManifest = z.infer<typeof viewManifestSchema>;

/** A role's or a Bot's instructions after their opening, in Markdown. */
export const templateInstructionsSchema = z.string().trim().min(1).max(BOT_SOUL_MAX);
