import { z } from "zod";

// What a person puts off for themselves. The rules of when it is back live here, because the server
// tells people about a returned card and every client counts what waits.

/** At most a month on, so what was put off comes back while it still matters. */
export const PUT_OFF_MAX_MS = 31 * 86_400_000;
/** An item with a deadline is back this long before it at the latest. */
const NEAR_MS = 86_400_000;

/** A key of For you's list. A card a Bot raised is postponed through `cards.postpone` instead. */
export const putOffItemSchema = z
  .string()
  .max(400)
  .regex(/^(decision|ask|card|request):.+$/);

export const setPutOffSchema = z.object({
  item: putOffItemSchema,
  /** When it is back, epoch ms; the client picks it in the person's own time zone. */
  until: z.number().int().positive(),
  /** How the item stood when it was put off. */
  mark: z.string().max(100),
});

export const putOffSchema = setPutOffSchema.extend({
  /** When it was put off. */
  since: z.number(),
});
export type PutOff = z.infer<typeof putOffSchema>;

/**
 * When a put-off item is back: at the time the person chose, or a day before its deadline when that
 * comes first. Put off within that last day, it is back at the deadline at the latest.
 */
export function returnsAt(
  { until, since }: Pick<PutOff, "until" | "since">,
  deadline: number | null,
): number {
  if (deadline === null || deadline <= since) return until;
  const near = deadline - NEAR_MS;
  return Math.min(until, near > since ? near : deadline);
}

/**
 * The reasons that end a put-off, in one place: its time came, its deadline is near, or the item no
 * longer stands as it did (`mark`), because the Bot asked something new on it or its work failed.
 * Ordinary activity is none of them. Null when the item is back, else when it will be.
 */
export function awayUntil(
  putOff: PutOff | undefined,
  { mark, deadline }: { mark: string; deadline: number | null },
  now: number,
): number | null {
  if (!putOff || putOff.mark !== mark) return null;
  const at = returnsAt(putOff, deadline);
  return at > now ? at : null;
}
