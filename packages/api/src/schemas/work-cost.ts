import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { usageLineSchema, usageWindowSchema } from "./budget.ts";
import { goalIdSchema } from "./goals.ts";
import { groupIdSchema } from "./groups.ts";
import { cardIdSchema } from "./hub.ts";
import { routineIdSchema } from "./routines.ts";
import { topicIdSchema } from "./topics.ts";

// What one piece of work cost (ADR-024), from the record Novogent keeps of each Hermes session.

/** The days a routine's cost looks back. */
export const ROUTINE_COST_DAYS = 30;

/** The kinds the usage page sums by; `other` is all that no work can be named for. */
export const WORK_GROUPS = ["chats", "routines", "cards", "groups", "other"] as const;
export type WorkGroup = (typeof WORK_GROUPS)[number];

/** A cost with what its figure leaves out. */
export const workLineSchema = usageLineSchema.extend({
  /** Some calls ran on a plan that includes them. */
  included: z.boolean(),
  /** Some calls ran on a model without a known price, so the cost is "at least" this. */
  unpriced: z.boolean(),
});
export type WorkLine = z.infer<typeof workLineSchema>;

/** One piece of work in a list of the costliest, named only for whoever may read it. */
export const costlyWorkSchema = workLineSchema.extend({
  kind: z.enum(["chat", "topic", "routine", "card", "group"]),
  /** The Bots that did it, the costliest first. */
  botIds: z.array(botIdSchema),
  /** What opens it: a topic's, routine's, card's or group's id; null for a person's main chat. */
  id: z.string().nullable(),
  /** Its name; null for a main chat, a topic without a title and work that is gone. */
  name: z.string().nullable(),
  /** The company review a routine runs under Novogent's own name for it. */
  review: z.enum(["weekly_review", "nightly_review", "morning_brief"]).nullable(),
  /** `open`: the caller may open it; `private`: it is not theirs to read; `gone`: nothing opens it. */
  state: z.enum(["open", "private", "gone"]),
});
export type CostlyWork = z.infer<typeof costlyWorkSchema>;

/** The usage of a period by the work it was for. */
export const workUsageSchema = z.object({
  days: usageWindowSchema,
  /** The same total the usage history gives. */
  total: usageLineSchema,
  /** Every kind, in a fixed order; together they are the total and `deleted`. */
  byKind: z.array(workLineSchema.extend({ kind: z.enum(WORK_GROUPS) })),
  /** The ten costliest pieces of work, the costliest first. */
  top: z.array(costlyWorkSchema),
  /** For the costliest day of the period and of this month: the work that was a third of it or more. */
  causes: z.array(z.object({ day: z.string(), work: costlyWorkSchema })),
  /** The cost of conversations deleted since, which Hermes's total no longer counts. */
  deleted: z.number().nonnegative(),
  /** Bots whose usage could not be read. */
  missing: z.array(botIdSchema),
});
export type WorkUsage = z.infer<typeof workUsageSchema>;

export const workUsageInputSchema = z.object({ days: usageWindowSchema.default(30) });

/** The work whose cost is asked for. */
export const workCostInputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("routine"), botId: botIdSchema, id: routineIdSchema }),
  z.object({ kind: z.literal("card"), id: cardIdSchema }),
  /** Every card handed over for the project. */
  z.object({ kind: z.literal("project"), id: goalIdSchema }),
  z.object({ kind: z.literal("group"), id: groupIdSchema }),
  /** The caller's main chat with the Bot, or one of their topics. */
  z.object({
    kind: z.literal("chat"),
    botId: botIdSchema,
    topic: topicIdSchema.nullable().default(null),
  }),
]);
export type WorkCostInput = z.input<typeof workCostInputSchema>;

/** How many of the newest runs a cost lists. */
export const COST_RUNS = 50;

export const workCostSchema = z.object({
  /** The days `total` and everything summed below cover; null for all that is on record. */
  days: z.number().int().nullable(),
  total: workLineSchema,
  /** The part of the total the Bot's helpers used. */
  helpers: workLineSchema,
  /** How many runs, or conversations, the total is made of. */
  runs: z.number().int().nonnegative(),
  /** The newest runs with their helpers, also from before the period; `id` is the run's own. */
  latest: z.array(
    workLineSchema.extend({
      id: z.string(),
      botId: botIdSchema.nullable(),
      startedAt: z.number(),
      endedAt: z.number().nullable(),
      model: z.string(),
    }),
  ),
  /** Per Bot; null stands for Bots the caller does not see. */
  byBot: z.array(workLineSchema.extend({ botId: botIdSchema.nullable() })),
  byModel: z.array(workLineSchema.extend({ model: z.string(), service: z.string() })),
  /**
   * A card's time at work and its time waiting so far, in milliseconds; null for other work and
   * while a board it lay on is out of reach.
   */
  time: z.object({ worked: z.number().nonnegative(), waited: z.number().nonnegative() }).nullable(),
});
export type WorkCost = z.infer<typeof workCostSchema>;
