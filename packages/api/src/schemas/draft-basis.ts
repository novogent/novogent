import { z } from "zod";

import { cardSourceSchema } from "./cards.ts";

/** What a Bot says a held message's facts come from; `link` where the source can be opened. */
const draftSourceSchema = z.object({
  title: cardSourceSchema.shape.title,
  link: cardSourceSchema.shape.link.optional(),
});
export type DraftSource = z.infer<typeof draftSourceSchema>;

const draftBasisSchema = z.object({
  basedOn: z
    .array(draftSourceSchema)
    .max(5)
    .default([])
    .describe("What the message's facts come from: an order, a page, a mail. Empty when nothing."),
  unsure: z
    .array(z.string().trim().min(1).max(200))
    .max(5)
    .default([])
    .describe("Each fact in the message you have no source for, in a few words. Empty when none."),
});
export type DraftBasis = z.infer<typeof draftBasisSchema>;

/** A Bot's note on its own waiting draft, which the person reads under the message. */
export const explainDraftInputSchema = draftBasisSchema
  .extend({ id: z.string().min(1).max(64).describe("The draft's id, from the held message.") })
  .refine(({ basedOn, unsure }) => basedOn.length + unsure.length > 0, {
    message: "name a source or a doubt",
  });

/** What the Bot said its draft rests on; null while it said nothing. */
export const draftBasisOf = (view: { data?: unknown }): DraftBasis | null =>
  z.object({ basis: draftBasisSchema }).safeParse(view.data).data?.basis ?? null;
