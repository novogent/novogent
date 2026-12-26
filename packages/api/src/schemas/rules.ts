import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { memberKeySchema } from "./company.ts";

// Working rules (ADR-030): how people want Bots to work, for everyone, a team, one Bot or one person.

export const RULE_SCOPES = ["company", "team", "bot", "person"] as const;
export const ruleScopeSchema = z.enum(RULE_SCOPES);
export type RuleScope = z.infer<typeof ruleScopeSchema>;

/** The characters of always-told rules each scope may hold, so that all of them fit one note. */
export const RULE_CHARS: Record<RuleScope, number> = {
  company: 3_000,
  team: 1_500,
  bot: 1_500,
  person: 1_500,
};
/** The guides, opened only for the work they name, that each scope may hold. */
export const RULE_GUIDES_MAX = 30;
export const RULE_TITLE_MAX = 80;
export const RULE_WHEN_MAX = 120;
export const RULE_GUIDE_CHARS = 20_000;
/** The proposals of one Bot that may wait at once, so that a routine cannot bury the people. */
export const RULE_PROPOSALS_MAX = 5;

const oneLine = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((text) => !/[\r\n]/.test(text), "one line");

/** A rule's content. A guide has `readWhen`, the work it is opened for; a rule without is always told. */
export const ruleTextSchema = z.object({
  title: oneLine(RULE_TITLE_MAX),
  readWhen: oneLine(RULE_WHEN_MAX).nullable(),
  text: z.string().trim().min(1).max(RULE_GUIDE_CHARS),
  /** Nothing narrower loosens it. Whoever answers for the scope writes one; never a person's own. */
  binding: z.boolean(),
});

/** A rule as the audit log keeps it, which an undo writes back. */
export const ruleValuesSchema = ruleTextSchema.extend({
  scope: ruleScopeSchema,
  team: memberKeySchema.nullable(),
  bot: botIdSchema.nullable(),
});
export type RuleValues = z.infer<typeof ruleValuesSchema>;

/** What a `rule` decision keeps in `data`: a change that waits to be seen, or a Bot's proposal. */
export const ruleChangeSchema = z.object({
  ruleId: z.string(),
  scope: ruleScopeSchema,
  team: memberKeySchema.nullable(),
  bot: botIdSchema.nullable(),
  before: ruleTextSchema.nullable(),
  after: ruleTextSchema.nullable(),
  /** Who asked for it, by name as it was then, and everyone whose change waits in it. */
  askedBy: z.string().nullable(),
  askers: z.array(z.string()),
  /** A Bot's proposal, which holds for nobody until it is accepted. */
  proposed: z.literal(true).optional(),
  /** Since when somebody's change of the rule waits, also through newer changes of it. */
  since: z.number().optional(),
  forOwner: z.boolean().optional(),
});
export type RuleChange = z.infer<typeof ruleChangeSchema>;

const ruleId = z.string().regex(/^rule-[0-9a-f]{16}$/);

export const ruleViewSchema = z.object({
  id: ruleId,
  scope: ruleScopeSchema,
  /** The lead of the team it is for, by member key. */
  team: memberKeySchema.nullable(),
  /** The Bot it is for. */
  bot: botIdSchema.nullable(),
  title: z.string(),
  readWhen: z.string().nullable(),
  /** Null for a guide in a list, whose text `rules.get` gives. */
  text: z.string().nullable(),
  binding: z.boolean(),
  updatedAt: z.number(),
  /** The person who wrote it last, and the Bot that did it for them. */
  updatedBy: z.string().nullable(),
  viaBot: z.string().nullable(),
  /** The caller may change it. */
  canEdit: z.boolean(),
  /**
   * A change an owner or the team's lead has not seen: whether it takes the rule away, and the
   * decision to answer when the caller is the one to see it.
   */
  waiting: z.object({ removal: z.boolean(), decision: z.string().nullable() }).nullable(),
});
export type RuleView = z.infer<typeof ruleViewSchema>;

export const rulesSchema = z.object({
  rules: z.array(ruleViewSchema),
  /** The teams the caller may write a rule for, by their lead, nearest first. */
  teams: z.array(
    z.object({
      lead: memberKeySchema,
      /** A person's name; a Bot's comes from the roster. */
      name: z.string().nullable(),
      /** The caller leads it or somebody above it, or is an owner, so they may bind it. */
      binds: z.boolean(),
    }),
  ),
  /** The Bots the caller may write a rule for: those they manage. */
  bots: z.array(botIdSchema),
  /** Whether the caller may write a binding rule for everyone. */
  owner: z.boolean(),
});
export type Rules = z.infer<typeof rulesSchema>;

export const ruleInputSchema = z.object({ id: ruleId });
/** `bot`: only what holds for that Bot whoever it works for, the strongest first. */
export const rulesInputSchema = z.object({ bot: botIdSchema.optional() }).optional();

const guard = {
  /** The `updatedAt` the caller read the rule with, so a later change is not overwritten. */
  updatedAt: z.number().int(),
};
const reason = z.string().trim().max(500).optional();

export const saveRuleInputSchema = z
  .object({
    /** The rule to change; a new one without it. A rule keeps its scope. */
    id: ruleId.optional(),
    updatedAt: guard.updatedAt.optional(),
    /** `person` unless the person said it holds for one Bot, for their team or for everyone. */
    scope: ruleScopeSchema.default("person"),
    team: memberKeySchema.nullable().default(null),
    /** The company ID of the Bot a `bot` rule is for. */
    bot: botIdSchema.nullable().default(null),
    title: ruleTextSchema.shape.title,
    readWhen: ruleTextSchema.shape.readWhen.default(null),
    text: ruleTextSchema.shape.text,
    binding: z.boolean().default(false),
    /** Why, in one sentence, for whoever sees the change. */
    reason,
  })
  .superRefine((input, ctx) => {
    if (input.id && input.updatedAt === undefined)
      ctx.addIssue({ code: "custom", path: ["updatedAt"], message: "needed to change a rule" });
    if ((input.scope === "team") !== (input.team !== null))
      ctx.addIssue({
        code: "custom",
        path: ["team"],
        message: "names the team of a team rule only",
      });
    if ((input.scope === "bot") !== (input.bot !== null))
      ctx.addIssue({ code: "custom", path: ["bot"], message: "names the Bot of a bot rule only" });
    if (input.binding && input.scope === "person")
      ctx.addIssue({
        code: "custom",
        path: ["binding"],
        message: "a person's own rule is never binding",
      });
  });
export type SaveRuleInput = z.infer<typeof saveRuleInputSchema>;

export const proposeRuleInputSchema = z
  .object({
    /** The rule to change or take away; a new one without it. */
    id: ruleId.optional(),
    updatedAt: guard.updatedAt.optional(),
    /** Whom a new rule is for: the Bot that proposes it, unless the lesson reaches further. */
    scope: ruleScopeSchema.default("bot"),
    team: memberKeySchema.nullable().default(null),
    /** Another Bot than the one that proposes it, by company ID. */
    bot: botIdSchema.nullable().default(null),
    /** Takes the rule `id` away instead of giving it a text. */
    remove: z.boolean().default(false),
    title: ruleTextSchema.shape.title.nullable().default(null),
    readWhen: ruleTextSchema.shape.readWhen.default(null),
    text: ruleTextSchema.shape.text.nullable().default(null),
    /** What happened that calls for it, in one or two sentences, for the person who decides. */
    reason: z.string().trim().min(1).max(500),
  })
  .superRefine((input, ctx) => {
    if ((input.id === undefined) !== (input.updatedAt === undefined))
      ctx.addIssue({ code: "custom", path: ["updatedAt"], message: "goes with the rule's id" });
    if (input.remove && !input.id)
      ctx.addIssue({ code: "custom", path: ["id"], message: "needed to take a rule away" });
    if (!input.remove && (input.title === null || input.text === null))
      ctx.addIssue({ code: "custom", path: ["text"], message: "a rule needs a title and a text" });
    if (!input.id && (input.scope === "team") !== (input.team !== null))
      ctx.addIssue({
        code: "custom",
        path: ["team"],
        message: "names the team of a team rule only",
      });
    if (input.bot !== null && input.scope !== "bot")
      ctx.addIssue({ code: "custom", path: ["bot"], message: "names the Bot of a bot rule only" });
  });
export type ProposeRuleInput = z.infer<typeof proposeRuleInputSchema>;

export const ruleProposedSchema = z.object({
  /** The decision a person answers; null when it holds already, as a lesson for the Bot's own work. */
  decision: z.string().nullable(),
  asked: z.enum(["owner", "lead", "manager", "person"]).nullable(),
});
export type RuleProposed = z.infer<typeof ruleProposedSchema>;

/** The error a full scope answers with. */
export const rulesFullSchema = z.object({
  of: z.enum(["chars", "guides"]),
  used: z.number(),
  max: z.number(),
});

export const removeRuleInputSchema = z.object({ id: ruleId, ...guard, reason });

export const ruleSavedSchema = z.object({
  id: ruleId,
  /** Who is told of the change and can undo it; null when nobody has to be. */
  told: z.enum(["owner", "lead"]).nullable(),
  /** The rule before the change, to put back a personal one, which the change log leaves out. */
  before: ruleTextSchema.nullable(),
});
export type RuleSaved = z.infer<typeof ruleSavedSchema>;
