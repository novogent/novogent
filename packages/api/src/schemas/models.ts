import { z } from "zod";

import { botIdSchema } from "./bots";

/** Setup names the primary explicitly. A selected companion never falls back to it. */
export const modelHomeSchema = z.union([z.literal("primary"), z.uuid()]);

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

export const setModelInputSchema = modelPickSchema.extend({
  botId: botIdSchema,
  /** The person chose a model Hermes flagged as costly. */
  confirmCostly: z.boolean().default(false),
});

/** `costly`: Hermes asks before it switches to a model that costs much more; nothing changed. */
export const setModelResultSchema = z.object({ outcome: z.enum(["saved", "costly"]) });
export type SetModelResult = z.infer<typeof setModelResultSchema>;
