import { installationChoiceSchema } from "./enrollment.ts";
import { z } from "zod";

import {
  answerStyleSchema,
  botDraftSchema,
  botIdSchema,
  newProfileNameSchema,
  templateLookSchema,
} from "./bots.ts";
import { adviceSchema, budgetLimitSchema, warnPercentSchema } from "./company.ts";
import { routineResultSchema, whenSchema } from "./routines.ts";
import { startersSchema } from "./starters.ts";
import {
  templateAccountSchema,
  templateLanguageSchema,
  templateSlugSchema,
} from "./template-format.ts";

// Ready-made templates and a company's plan as people and Bots read them. The folder they come from
// is described in ./template-format.

export const placementInput = z.strictObject({
  homes: z.record(newProfileNameSchema, installationChoiceSchema),
});
export const planPlacement = z.strictObject({
  roles: z.array(
    z.strictObject({
      id: newProfileNameSchema,
      home: installationChoiceSchema,
      botId: botIdSchema.nullable(),
      locked: z.boolean(),
      issue: z.enum(["offline", "profile", "model", "tools", "skills", "missing"]).nullable(),
    }),
  ),
});
export type PlanPlacement = z.infer<typeof planPlacement>;

const nameAndAbout = z.object({ name: z.string(), about: z.string() });

const routineViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  when: whenSchema,
  result: routineResultSchema,
  instruction: z.string(),
  /** A script decides first whether there is work, so most runs wake nobody. */
  checked: z.boolean(),
  why: z.string(),
});

/** A ready-made Bot as the new Bot screen lists it. */
export const roleSummarySchema = z.object({
  id: templateSlugSchema,
  version: z.string(),
  title: z.string(),
  promise: z.string(),
  purpose: z.string(),
  names: z.array(z.string()),
  hue: z.number(),
  look: templateLookSchema,
  answers: answerStyleSchema.partial(),
});
export type RoleSummary = z.infer<typeof roleSummarySchema>;

/** A ready-made Bot with everything that comes with it. */
export const roleViewSchema = roleSummarySchema.extend({
  instructions: z.string(),
  /** The ways to start a chat with it. */
  starters: startersSchema,
  keeps: z.array(z.string()),
  tools: z.object({ on: z.array(z.string()), off: z.array(z.string()) }),
  skills: z.array(nameAndAbout),
  views: z.array(nameAndAbout),
  accounts: z.array(templateAccountSchema),
  routines: z.array(routineViewSchema),
  firstTask: z.object({ title: z.string(), body: z.string() }).nullable(),
  records: z.array(nameAndAbout),
  /** For the main Bot: when the role fits, what it needs and the mistakes it makes. */
  guide: z.string(),
});
export type RoleView = z.infer<typeof roleViewSchema>;

/** A ready view as a list shows it. */
export const readyViewSchema = z.object({
  id: z.string(),
  version: z.string(),
  title: z.string(),
  promise: z.string(),
  use: z.string(),
  /** Whether the company has a view of this name. */
  here: z.boolean(),
});
export type ReadyViewEntry = z.infer<typeof readyViewSchema>;

/** A ready view as a screen draws it with its sample, before anyone adds it. */
export const drawnReadyViewSchema = z.object({
  template: z.string(),
  schema: z.record(z.string(), z.unknown()),
  sample: z.unknown(),
  css: z.string(),
});

/** A company template as a list shows it. */
export const companySummarySchema = z.object({
  id: templateSlugSchema,
  version: z.string(),
  title: z.string(),
  promise: z.string(),
  fits: z.string(),
  /** Its starting team, then who joins later. */
  bots: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      purpose: z.string(),
      hue: z.number(),
      look: templateLookSchema,
      start: z.enum(["now", "later"]),
    }),
  ),
});
export type CompanySummary = z.infer<typeof companySummarySchema>;

/** Every ready-made template this Novogent can install, in one language. */
export const templateCatalogSchema = z.object({
  roles: z.array(roleSummarySchema),
  companies: z.array(companySummarySchema),
});
export type TemplateCatalogView = z.infer<typeof templateCatalogSchema>;

/** The routine runs of a week, and how many of them always use the model. */
export const planCostSchema = z.object({
  bots: z.number().int(),
  runs: z.number().int(),
  waking: z.number().int(),
});

/** A company's plan, or the template it would start from, as its page shows it. */
export const planViewSchema = z.object({
  id: z.string(),
  version: z.string(),
  title: z.string(),
  promise: z.string(),
  fits: z.string(),
  language: templateLanguageSchema,
  company: z.string().nullable(),
  questions: z.array(z.object({ id: z.string(), ask: z.string(), changes: z.string() })),
  /** What the main Bot keeps, and what its instructions gain. */
  main: z.object({ keeps: z.array(z.string()), instructions: z.string().nullable() }),
  bots: z.array(
    z.object({
      id: z.string(),
      role: z.string().nullable(),
      name: z.string(),
      purpose: z.string(),
      hue: z.number(),
      look: templateLookSchema,
      start: z.enum(["now", "later"]),
      when: z.string().nullable(),
      why: z.string(),
      reportsTo: z.string(),
      keeps: z.array(z.string()),
      skills: z.array(z.string()),
      accounts: z.array(templateAccountSchema),
      firstTask: z.string().nullable(),
      /** The company Bot bound to this plan role, or null until one joins. */
      botId: botIdSchema.nullable(),
    }),
  ),
  goals: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      target: z.number(),
      unit: z.string(),
      kind: z.enum(["atLeast", "atMost"]).nullable(),
      why: z.string(),
    }),
  ),
  policy: z.object({
    act: z.string().nullable(),
    record: z.string().nullable(),
    spendLimitCents: z.number().nullable(),
    holdSends: z.boolean().nullable(),
    advice: adviceSchema.nullable(),
    reviewBot: z.string().nullable(),
    closedList: z.array(z.string()),
  }),
  budgets: z.array(
    z.object({
      of: z.enum(["company", "bot", "team"]),
      bot: z.string().nullable(),
      limitCents: budgetLimitSchema,
      warnPercent: warnPercentSchema,
    }),
  ),
  routines: z.array(routineViewSchema.extend({ bot: z.string(), until: z.string().nullable() })),
  skills: z.array(nameAndAbout.extend({ bots: z.array(z.string()) })),
  views: z.array(nameAndAbout.extend({ id: z.string() })),
  groups: z.array(z.object({ name: z.string(), bots: z.array(z.string()) })),
  records: z.array(nameAndAbout),
  /** For the team it starts with, and for everyone in it. */
  cost: z.object({ start: planCostSchema, all: planCostSchema }),
});
export type PlanView = z.infer<typeof planViewSchema>;

export const planIssueSchema = z.object({
  level: z.enum(["error", "warning"]),
  part: z.string(),
  message: z.string(),
});

/** How a plan differs from its template; `kept` is an example left as the template has it. */
export const planChangeSchema = z.object({
  part: z.string(),
  kind: z.enum(["added", "removed", "changed", "kept"]),
  name: z.string(),
  fields: z.array(z.string()),
  /** Why, as the main Bot tells the owner; null while it has not said. */
  reason: z.string().nullable(),
});
export type PlanChangeView = z.infer<typeof planChangeSchema>;

/** The stages of bringing a plan in, in their order. */
export const applyStageSchema = z.enum([
  "files",
  "bot",
  "rules",
  "goals",
  "skills",
  "routines",
  "main",
  "views",
  "groups",
  "tasks",
]);
export type ApplyStage = z.infer<typeof applyStageSchema>;

/** Bringing the plan in, stage by stage; `bot` names the Bot a stage makes. */
export const applyStepSchema = z.object({
  stage: applyStageSchema,
  bot: z.string().nullable(),
  state: z.enum(["waiting", "working", "done", "failed"]),
});
export type ApplyStep = z.infer<typeof applyStepSchema>;

/** The company's plan with what is wrong, what changed and how far it is brought in. */
export const planStateSchema = z.object({
  /** Null while its files cannot be read; `issues` then says why. */
  plan: planViewSchema.nullable(),
  /** Nothing keeps it from being applied. */
  ready: z.boolean(),
  issues: z.array(planIssueSchema),
  changes: z.array(planChangeSchema),
  /** When it was last applied to the end; null for a draft nobody applied yet. */
  appliedAt: z.number().nullable(),
  /** The parts that did not arrive the last time, with why. */
  problems: z.array(
    /** `name` as the plan calls the part; null for one only its kind names. */
    z.object({ part: z.string(), name: z.string().nullable(), message: z.string() }),
  ),
  /** The run going on now; null when none is. */
  steps: z.array(applyStepSchema).nullable(),
});
export type PlanState = z.infer<typeof planStateSchema>;

/** A plan's check, short enough for a Bot to read after each edit. */
export const planCheckSchema = planStateSchema
  .pick({ ready: true, issues: true, changes: true })
  .extend({
    cost: planViewSchema.shape.cost.nullable(),
    /** What the Bot does now, told where it would otherwise stop to ask. */
    next: z.string(),
  });

/**
 * The part of a template or a plan whose texts are read: `bots.sales`, `skills.billing`, `files` for
 * what it copies into the working folder, `guide` for what it tells the main Bot.
 */
export const planPartSchema = z.string().regex(/^(?:main|guide|files|(?:bots|skills)\.[\w-]+)$/);

/** Makes a Bot from a ready-made one: the editor's fields, and what of the role comes with it. */
export const addBotInputSchema = botDraftSchema.extend({
  home: installationChoiceSchema,
  profileName: newProfileNameSchema,
  template: templateSlugSchema,
  /** The language of the routines, the records and the first task that come with it. */
  language: templateLanguageSchema,
  /** The routines it gets, by id; left out, all of them. */
  routines: z.array(templateSlugSchema).max(12).optional(),
  /** Whether it starts on its first task; left out, it does. */
  firstTask: z.boolean().optional(),
});
