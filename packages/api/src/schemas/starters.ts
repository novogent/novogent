import { z } from "zod";

// The ways to start a chat with a Bot. Pressing one puts its message in the box, where the person
// fills in the rest and sends it, so a starter never starts work by itself.

/** The most ways to start a Bot shows. */
export const STARTERS_MAX = 3;
export const STARTER_LABEL_MAX = 60;
export const STARTER_MESSAGE_MAX = 1000;

/** The kinds of connection a starter names when any service of that kind will do. */
export const STARTER_KINDS = ["mail", "calendar"] as const;
export type StarterKind = (typeof STARTER_KINDS)[number];

export const starterSchema = z.strictObject({
  label: z
    .string()
    .trim()
    .min(1)
    .max(STARTER_LABEL_MAX)
    .meta({ description: "What the button says, in the person's language." }),
  message: z
    .string()
    .trim()
    .min(1)
    .max(STARTER_MESSAGE_MAX)
    .meta({ description: "The whole message it puts in the box, in the person's language." }),
  /** Left out, it works with nothing connected. */
  needs: z
    .string()
    .regex(/^[a-z0-9][a-z0-9_.-]{0,63}$/)
    .optional()
    .meta({
      description:
        "What the Bot must have connected before it shows: `mail`, `calendar` or a connection's name.",
    }),
});
export type Starter = z.infer<typeof starterSchema>;

export const startersSchema = z.array(starterSchema).max(STARTERS_MAX);

/** The starters of a stored or shared list that have both parts; a broken one is left out. */
export function wholeStarters(value: unknown): Starter[] {
  if (!Array.isArray(value)) return [];
  return value
    .flatMap((each) => {
      const starter = starterSchema.safeParse(each);
      return starter.success ? [starter.data] : [];
    })
    .slice(0, STARTERS_MAX);
}

/** Whether two lists show and send the same. */
export const sameStarters = (a: readonly Starter[], b: readonly Starter[]): boolean =>
  a.length === b.length &&
  a.every((starter, index) => {
    const other = b[index];
    return (
      starter.label === other?.label &&
      starter.message === other.message &&
      starter.needs === other.needs
    );
  });
