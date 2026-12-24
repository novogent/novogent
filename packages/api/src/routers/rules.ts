import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { decisionDesk } from "../company/decisions";
import {
  NotTheirBot,
  NotTheirTeam,
  ProposalRefused,
  RuleConflict,
  ruleDesk,
  RuleIsBinding,
  RuleNotFound,
  RulesFull,
  type RuleWrite,
} from "../company/rules";
import { personProcedure, protectedProcedure } from "../index";
import {
  proposeRuleInputSchema,
  removeRuleInputSchema,
  RULE_PROPOSALS_MAX,
  ruleInputSchema,
  ruleProposedSchema,
  ruleSavedSchema,
  rulesFullSchema,
  rulesInputSchema,
  rulesSchema,
  ruleViewSchema,
  saveRuleInputSchema,
  type RuleSaved,
} from "../schemas/rules";

// Working rules (ADR-030): how people want Bots to work. Everyone writes the company's, their teams',
// their own and those of the Bots they manage; whoever answers for the scope sees another person's
// change and can undo it.

const ERRORS = {
  NOT_FOUND: {},
  RULES_FULL: {
    status: 422,
    data: rulesFullSchema,
  },
} as const;

/** Why a proposal goes to nobody, for the Bot that made it. */
const PROPOSAL_WORDS: Record<ProposalRefused["why"], string> = {
  waits: "A proposal for this rule waits for a person's answer already. Go on with your work.",
  declined: "A person declined this proposal lately. Do not make it again; go on with your work.",
  many: `${RULE_PROPOSALS_MAX} of your proposals wait for a person already. Go on with your work.`,
  shared: "Others read this conversation too, so propose no rule for one person here.",
  same: "The rule says this already.",
};

/** A refusal of a save or a removal, in words the Bot that asked can act on. */
function refusal(
  error: unknown,
  errors: {
    NOT_FOUND: () => Error;
    RULES_FULL: (options: { message: string; data: z.infer<typeof rulesFullSchema> }) => Error;
  },
): never {
  if (error instanceof RuleNotFound) throw errors.NOT_FOUND();
  if (error instanceof RuleConflict)
    throw new ORPCError("CONFLICT", {
      message: "The rule has changed since you read it. Read it again before you change it.",
    });
  if (error instanceof RuleIsBinding)
    throw new ORPCError("FORBIDDEN", {
      message:
        "Only whoever answers for these rules makes one binding or changes one that is: an owner for the company's, its lead for a team's. A person's own rule is never binding.",
    });
  if (error instanceof NotTheirTeam)
    throw new ORPCError("FORBIDDEN", {
      message: "The person is neither in that team nor above it, so they write no rule for it.",
    });
  if (error instanceof NotTheirBot)
    throw new ORPCError("FORBIDDEN", {
      message: "Only someone who manages that Bot writes its rules.",
    });
  if (error instanceof ProposalRefused)
    throw new ORPCError("CONFLICT", { message: PROPOSAL_WORDS[error.why] });
  if (error instanceof RulesFull)
    throw errors.RULES_FULL({
      message:
        error.of === "chars"
          ? `The rules told in every conversation would take ${error.used} of ${error.max} characters. Shorten or join them, or save the longer text as a guide with readWhen.`
          : `This would be guide ${error.used} of at most ${error.max}. Join guides that belong together.`,
      data: { of: error.of, used: error.used, max: error.max },
    });
  throw error;
}

const saved = ({ id, before, waitsFor }: RuleWrite): RuleSaved => ({
  id,
  before,
  told: waitsFor === null ? null : waitsFor === "owner" ? "owner" : "lead",
});

export const rulesRouter = {
  /**
   * The rules the caller may read, each guide without its text: the company's, their teams', their
   * own and those of the Bots they manage; an owner reads every team's and Bot's. A Bot reads the
   * ones its turn works by. With `bot`, whoever manages that Bot reads what holds for it.
   */
  list: protectedProcedure
    .input(rulesInputSchema)
    .output(rulesSchema)
    .handler(({ context: { db, access, bot }, input }) => {
      if (!input?.bot) return ruleDesk(db).list({ access, bot });
      access.require(input.bot, "manage");
      return ruleDesk(db).listOf({ access, bot }, input.bot);
    }),

  get: protectedProcedure
    .input(ruleInputSchema)
    .output(ruleViewSchema)
    .errors({ NOT_FOUND: {} })
    .handler(({ context: { db, access, bot }, input, errors }) =>
      ruleDesk(db)
        .get({ access, bot }, input.id)
        .catch((error: unknown) => {
          if (error instanceof RuleNotFound) throw errors.NOT_FOUND();
          throw error;
        }),
    ),

  /** Writes a rule, which holds from the next turn on, and shows it to whoever answers for it. */
  save: personProcedure
    .input(saveRuleInputSchema)
    .output(ruleSavedSchema)
    .errors(ERRORS)
    .handler(async ({ context, input, errors }) => {
      const { access, actor, person } = context;
      const author = { userId: person.id, owner: access.owner };
      const written = await ruleDesk(context.db)
        .save(actor, author, input)
        .catch((error: unknown) => refusal(error, errors));
      decisionDesk(context).ruleChanged(written);
      return saved(written);
    }),

  /**
   * Proposes a new rule, a new text for one or its removal, from work a Bot does alone: a routine or
   * a card. It holds for nobody until a person accepts it, except a lesson for the Bot's own work
   * under a person who manages it, which holds at once. In a conversation the Bot asks there.
   */
  propose: protectedProcedure
    .input(proposeRuleInputSchema)
    .output(ruleProposedSchema)
    .errors(ERRORS)
    .handler(async ({ context, input, errors }) => {
      const { access, bot } = context;
      if (!bot?.work || bot.person)
        throw new ORPCError("FORBIDDEN", {
          message:
            "Only a Bot at work alone proposes a rule. Ask the person in this conversation, and save it when they say yes.",
        });
      const proposed = await ruleDesk(context.db)
        .propose(
          {
            botId: bot.profile,
            userId: bot.work.userId,
            shared: bot.work.shared === true,
            outside: bot.work.outside === true,
            manages: (id) => access.may(id, "manage"),
          },
          input,
        )
        .catch((error: unknown) => refusal(error, errors));
      if (proposed.decision === null) {
        decisionDesk(context).ruleChanged(proposed.written);
        return { decision: null, asked: null };
      }
      decisionDesk(context).ruleProposed(proposed.decision);
      return proposed;
    }),

  /** Takes a rule away, seen by the same person a change would be. */
  remove: personProcedure
    .input(removeRuleInputSchema)
    .output(ruleSavedSchema)
    .errors(ERRORS)
    .handler(async ({ context, input, errors }) => {
      const { access, actor, person } = context;
      const author = { userId: person.id, owner: access.owner };
      const written = await ruleDesk(context.db)
        .remove(actor, author, input)
        .catch((error: unknown) => refusal(error, errors));
      decisionDesk(context).ruleChanged(written);
      return saved(written);
    }),
};
