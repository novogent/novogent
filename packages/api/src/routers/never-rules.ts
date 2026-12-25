import type { Context } from "../context";
import {
  addNeverRule,
  NeverRulesFull,
  removeNeverRule,
  tryNeverRule,
} from "../company/never-rules";
import { readNeverRules } from "../company/never-file";
import { protectedProcedure, superadminProcedure } from "../index";
import {
  neverChangedSchema,
  neverExampleSchema,
  neverRuleIdSchema,
  neverRulesSchema,
  neverRuleValuesSchema,
  neverTriedSchema,
} from "../schemas/never-rules";
import { z } from "zod";

// What Bots never do (company/never-rules.ts). Owners change it and a Bot may add to it; everybody
// reads the rules that hold for the Bots they work with, as they read the operating policy.

const changed = async (context: Pick<Context, "db">, holds: boolean) => ({
  rules: await readNeverRules(context.db),
  holds,
});

export const neverRulesRouter = {
  /** What Bots never do, oldest first; a rule for some Bots shows to whoever sees one of them. */
  list: protectedProcedure.output(neverRulesSchema).handler(async ({ context }) => {
    const { access } = context;
    const rules = await readNeverRules(context.db);
    return {
      rules: access.owner
        ? rules
        : rules.flatMap((rule) => {
            if (rule.bots === null) return [rule];
            const bots = rule.bots.filter((botId) => access.sees(botId));
            return bots.length > 0 ? [{ ...rule, bots }] : [];
          }),
    };
  }),

  /** Forbids an action, or a recipient, from the next call on. An audit entry with its undo. */
  add: superadminProcedure
    .input(neverRuleValuesSchema)
    .output(neverChangedSchema)
    .errors({ FULL: { status: 409 } })
    .handler(async ({ context, input, errors }) => {
      const holds = await addNeverRule(context, context.actor, input).catch((error: unknown) => {
        throw error instanceof NeverRulesFull ? errors.FULL() : error;
      });
      return changed(context, holds);
    }),

  /** Takes a rule away, which only a person does. An audit entry with its undo. */
  remove: superadminProcedure
    .input(z.object({ id: neverRuleIdSchema }))
    .output(neverChangedSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      const holds = await removeNeverRule(context, context.actor, input.id);
      if (holds === null) throw errors.NOT_FOUND();
      return changed(context, holds);
    }),

  /** Whether a call like this one would be refused, and by which rule. Nothing is called. */
  try: superadminProcedure
    .input(neverExampleSchema)
    .output(neverTriedSchema)
    .handler(({ context, input }) => tryNeverRule(context, input)),
};
