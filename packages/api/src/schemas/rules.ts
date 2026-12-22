import { z } from "zod";

import { memberKeySchema } from "./company";

// Working rules (ADR-030): how people want Bots to work, for everyone, for a team or for one person.

export const RULE_SCOPES = ["company", "team", "person"] as const;
export const ruleScopeSchema = z.enum(RULE_SCOPES);
export type RuleScope = z.infer<typeof ruleScopeSchema>;

/** The characters of always-told rules each scope may hold, so that all of them fit one note. */
export const RULE_CHARS: Record<RuleScope, number> = { company: 3_000, team: 1_500, person: 1_500 };
/** The guides, opened only for the work they name, that each scope may hold. */
export const RULE_GUIDES_MAX = 30;
export const RULE_TITLE_MAX = 80;
export const RULE_WHEN_MAX = 120;
export const RULE_GUIDE_CHARS = 20_000;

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
  /** Nothing narrower loosens it. Only an owner writes one, and only for the company. */
  binding: z.boolean(),
});

/** A rule as the audit log keeps it, which an undo writes back. */
export const ruleValuesSchema = ruleTextSchema.extend({
  scope: ruleScopeSchema,
  team: memberKeySchema.nullable(),
});
export type RuleValues = z.infer<typeof ruleValuesSchema>;

/** Which record a change that waits to be seen has: what a `rule` decision keeps in `data`. */
export const ruleChangeSchema = z.object({
  ruleId: z.string(),
  scope: ruleScopeSchema,
  team: memberKeySchema.nullable(),
  before: ruleTextSchema.nullable(),
  after: ruleTextSchema.nullable(),
  /** Who asked for it, by name as it was then, and everyone whose change waits in it. */
  askedBy: z.string().nullable(),
  askers: z.array(z.string()),
  forOwner: z.boolean().optional(),
});
export type RuleChange = z.infer<typeof ruleChangeSchema>;

const ruleId = z.string().regex(/^rule-[0-9a-f]{16}$/);

export const ruleViewSchema = z.object({
  id: ruleId,
  scope: ruleScopeSchema,
  /** The lead of the team it is for, by member key. */
  team: memberKeySchema.nullable(),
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
    }),
  ),
  /** Whether the caller may write a binding rule. */
  owner: z.boolean(),
});
export type Rules = z.infer<typeof rulesSchema>;

export const ruleInputSchema = z.object({ id: ruleId });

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
    /** `person` unless the person said it holds for their team or for everyone. */
    scope: ruleScopeSchema.default("person"),
    team: memberKeySchema.nullable().default(null),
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
    if (input.binding && input.scope !== "company")
      ctx.addIssue({
        code: "custom",
        path: ["binding"],
        message: "only a company rule is binding",
      });
  });
export type SaveRuleInput = z.infer<typeof saveRuleInputSchema>;

export const removeRuleInputSchema = z.object({ id: ruleId, ...guard, reason });

export const ruleSavedSchema = z.object({
  id: ruleId,
  /** Who is told of the change and can undo it; null when nobody has to be. */
  told: z.enum(["owner", "lead"]).nullable(),
  /** The rule before the change, to put back a personal one, which the change log leaves out. */
  before: ruleTextSchema.nullable(),
});
export type RuleSaved = z.infer<typeof ruleSavedSchema>;
