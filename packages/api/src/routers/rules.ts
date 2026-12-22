import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { decisionDesk } from "../company/decisions";
import {
  NotTheirTeam,
  RuleConflict,
  ruleDesk,
  RuleIsBinding,
  RuleNotFound,
  RulesFull,
  type RuleWrite,
} from "../company/rules";
import { personProcedure, protectedProcedure } from "../index";
import {
  removeRuleInputSchema,
  ruleInputSchema,
  ruleSavedSchema,
  rulesSchema,
  ruleViewSchema,
  saveRuleInputSchema,
  type RuleSaved,
} from "../schemas/rules";

// Working rules (ADR-030): how people want Bots to work. Everyone writes the company's, their teams'
// and their own; whoever answers for the scope sees another person's change and can undo it.

const ERRORS = {
  NOT_FOUND: {},
  RULES_FULL: {
    status: 422,
    data: z.object({ of: z.enum(["chars", "guides"]), used: z.number(), max: z.number() }),
  },
} as const;

/** A refusal of a save or a removal, in words the Bot that asked can act on. */
function refusal(
  error: unknown,
  errors: {
    NOT_FOUND: () => Error;
    RULES_FULL: (options: {
      message: string;
      data: { of: "chars" | "guides"; used: number; max: number };
    }) => Error;
  },
): never {
  if (error instanceof RuleNotFound) throw errors.NOT_FOUND();
  if (error instanceof RuleConflict)
    throw new ORPCError("CONFLICT", {
      message: "The rule has changed since you read it. Read it again before you change it.",
    });
  if (error instanceof RuleIsBinding)
    throw new ORPCError("FORBIDDEN", {
      message: "Only an owner makes a company rule binding, or changes one that is.",
    });
  if (error instanceof NotTheirTeam)
    throw new ORPCError("FORBIDDEN", {
      message: "The person is not in that team, so they write no rule for it.",
    });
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
   * The rules the caller may read, each guide without its text: the company's, their teams' and
   * their own; an owner reads every team's. A Bot reads the ones its turn works by.
   */
  list: protectedProcedure
    .output(rulesSchema)
    .handler(({ context: { db, access, bot } }) => ruleDesk(db).list({ access, bot })),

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
