import { z } from "zod";

import { botIdSchema } from "@novogent/api/schemas/bots";

/**
 * Where Bots may work (ADR-031), from the loosest: `people` sets no rule, `workspace` keeps Bots off
 * people's own computers, and `one` keeps every Bot on its own computer, the workspace's own.
 */
export const workPlaceValueSchema = z.enum(["people", "workspace", "one"]);
export type WorkPlaceValue = z.infer<typeof workPlaceValueSchema>;

/** The rule in force, when it last changed and the name of who changed it. */
export const workPlaceSchema = z.object({
  value: workPlaceValueSchema,
  updatedAt: z.number().nullable(),
  updatedBy: z.string().nullable(),
  /**
   * The strictest rule the Hermes holds that this workspace did not set, so its Bots are held either
   * way; null without one.
   */
  others: workPlaceValueSchema.exclude(["people"]).nullable(),
  /**
   * Whether this workspace's Hermes has the rule as set here. False while the rule is on means its
   * plugin holds no Bot back for it; null when Hermes could not be read.
   */
  onHermes: z.boolean().nullable(),
});
export type WorkPlace = z.infer<typeof workPlaceSchema>;

const named = z.object({ botId: botIdSchema, name: z.string() });

/** What `one` would stop as things stand. A list is empty where nothing was found. */
export const workPlaceStopsSchema = z.object({
  /** Bots whose commands run on another computer, with Hermes's name of the place. */
  places: z.array(named.extend({ place: z.string() })),
  /** Bots whose browser runs in the cloud, or is one Hermes connects to. */
  browsers: z.array(named),
  /**
   * Bots on a paired computer, which take no work at all; their routines that are on and their open
   * cards, null where that computer did not answer.
   */
  paired: z.array(
    named.extend({ routines: z.number().int().nullable(), cards: z.number().int().nullable() }),
  ),
  /** Bots that have a person's own computer in a conversation now. */
  people: z.array(named),
  /** The SSH machines saved for Bots, by name. */
  machines: z.array(z.string()),
  /** Bots without the workspace rules, whose calls nothing checks. */
  unguarded: z.array(named),
  /** Bots whose place or browser could not be checked; a call that cannot be told is refused. */
  unchecked: z.array(named),
  /** What leaves this computer goes through a proxy, which the rule never stops. */
  proxy: z.boolean(),
});
export type WorkPlaceStops = z.infer<typeof workPlaceStopsSchema>;

export const workPlaceEffectSchema = z.object({
  stops: workPlaceStopsSchema,
  /** Names exactly this preview; turning the rule on takes it back. */
  digest: z.string().regex(/^[0-9a-f]{64}$/),
});
export type WorkPlaceEffect = z.infer<typeof workPlaceEffectSchema>;

/**
 * `one` needs the preview its owner saw. `workspace` stops only people's own computers, which its
 * choice says, and ending a rule starts nothing by itself.
 */
export const setWorkPlaceInputSchema = z.discriminatedUnion("value", [
  z.object({ value: z.literal("one"), digest: workPlaceEffectSchema.shape.digest }),
  z.object({ value: z.literal("workspace") }),
  /** `others` also ends the rules this workspace did not set (`WorkPlace.others`). */
  z.object({ value: z.literal("people"), others: z.literal(true).optional() }),
]);
export type SetWorkPlaceInput = z.infer<typeof setWorkPlaceInputSchema>;
