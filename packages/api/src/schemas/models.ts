import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { memberKeySchema } from "./company.ts";

/**
 * How hard a Bot thinks before it answers. `auto` is Hermes's own default; the others ask for
 * less or more. Hermes's effort words do not reach clients.
 */
export const THINKING_LEVELS = ["auto", "quick", "deep", "max"] as const;
export const thinkingSchema = z.enum(THINKING_LEVELS);
export type Thinking = z.infer<typeof thinkingSchema>;

/**
 * Hermes's effort words read as Novogent's levels; its default (medium) and any word it adds later
 * are Auto. `persistent` (1.0.7) asks for the most and keeps asking, so it reads as Max.
 */
export function thinkingOf(effort: string): Thinking {
  if (effort === "none" || effort === "minimal" || effort === "low") return "quick";
  if (effort === "high") return "deep";
  if (effort === "xhigh" || effort === "max" || effort === "ultra" || effort === "persistent") {
    return "max";
  }
  return "auto";
}

export const modelPickSchema = z.object({
  /** The model service (a Hermes provider slug such as "anthropic"). */
  service: z.string().min(1).max(128),
  model: z.string().min(1).max(256),
});
export type ModelPick = z.infer<typeof modelPickSchema>;

export const modelInfoSchema = z.object({
  id: z.string(),
  reasoning: z.boolean(),
  /** US dollars per million tokens read and written, as the service lists them; null when it lists none. */
  price: z.object({ input: z.number().nonnegative(), output: z.number().nonnegative() }).nullable(),
  /** The model is at its own limit until then. */
  restingUntil: z.date().nullable(),
});
export type ModelInfo = z.infer<typeof modelInfoSchema>;

export const modelGroupSchema = z.object({
  service: z.string(),
  /** The service's name as Hermes shows it. */
  name: z.string(),
  /** The whole service is at its limit until then. */
  restingUntil: z.date().nullable(),
  /**
   * The service's sign-in expired: it offers nothing until someone signs in again, and lists only
   * the model the Bot is on, so the Bot's choice still shows.
   */
  signInExpired: z.boolean(),
  /**
   * For a service that offers many makers' models, the newest few of each, which the list shows
   * before the rest; empty shows every model.
   */
  featured: z.array(z.string()),
  models: z.array(modelInfoSchema),
});
export type ModelGroup = z.infer<typeof modelGroupSchema>;

/** Every model a Bot can use now, grouped by service, with what it uses and how hard it thinks. */
export const modelOptionsSchema = z.object({
  current: modelPickSchema.nullable(),
  groups: z.array(modelGroupSchema),
  /** Pinned models of this installation, `service::model`, in the order they were pinned. */
  pins: z.array(z.string()),
  thinking: thinkingSchema,
});
export type ModelOptions = z.infer<typeof modelOptionsSchema>;

/** The person agreed to what Hermes warned of about this model. */
export const confirmedSchema = z.boolean().default(false);

export const setModelInputSchema = modelPickSchema.extend({
  botId: botIdSchema,
  confirmed: confirmedSchema,
});

/** The model a Bot's helpers work with; null is the Bot's own. */
export const helpersModelSchema = z.object({ pick: modelPickSchema.nullable() });

export const setHelpersInputSchema = helpersModelSchema.extend({ botId: botIdSchema });

export const helpersCarryOnSchema = z.object({
  /** Whether a helper that a limit or a restart cut off goes on by itself. */
  carryOn: z.boolean(),
});

/** `budgeted`: a budget covers the Bot, without which the switch cannot be turned on. */
export const helpersSettingsSchema = helpersModelSchema
  .extend(helpersCarryOnSchema.shape)
  .extend({ budgeted: z.boolean() });

/** Why Hermes asks first: the price, training on what the model is sent, or its own English words. */
export const modelWarningSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("cost") }),
  z.object({ kind: z.literal("training") }),
  z.object({ kind: z.literal("other"), message: z.string() }),
]);
export type ModelWarning = z.infer<typeof modelWarningSchema>;

/** `confirm`: nothing changed; the person reads `warnings` and agrees with `confirmed`. */
export const setModelResultSchema = z.object({
  outcome: z.enum(["saved", "confirm"]),
  warnings: z.array(modelWarningSchema),
});
export type SetModelResult = z.infer<typeof setModelResultSchema>;

/**
 * The model a team or a Bot works with. `own` was chosen for it; without one it takes `pick`, from
 * the team `team` leads or, with none, from the workspace, whose model is the main Bot's. The main
 * Bot follows nothing, so its `pick` is null.
 */
export const followedModelSchema = z.object({
  own: modelPickSchema.nullable(),
  team: memberKeySchema.nullable(),
  pick: modelPickSchema.nullable(),
});
export type FollowedModel = z.infer<typeof followedModelSchema>;

/** The model of the team `team` leads; null has it take the one above it. */
export const setTeamModelInputSchema = z.object({
  team: memberKeySchema,
  pick: modelPickSchema.nullable(),
  confirmed: confirmedSchema,
});
/** `kept`: the Bots that could not take the model and stay on theirs. */
export const setTeamModelResultSchema = setModelResultSchema.extend({
  kept: z.array(botIdSchema),
});
export type SetTeamModelResult = z.infer<typeof setTeamModelResultSchema>;

export const setModelResult = (warnings: ModelWarning[]): SetModelResult => ({
  outcome: warnings.length > 0 ? "confirm" : "saved",
  warnings,
});
