import { HermesApiError, sentMail, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

// One reading of a person's sent mail, run on the home of the Bot whose model service reads it. The
// company server checked whose mailbox it is before it sends any of these.

const job = z.string().min(8).max(100);
const alias = z.string().min(1).max(64).nullable();

export const sentMailAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("labels"), alias }),
  z.strictObject({
    op: z.literal("learn"),
    alias,
    job,
    label: z.string().min(1).max(200).nullable(),
    search: z.string().min(1).max(300).nullable(),
    after: z.number().int().nonnegative(),
    most: z.number().int().min(1).max(30),
    seen: z.array(z.string().max(200)).max(500),
    known: z
      .array(
        z.strictObject({
          kind: z.enum(["tone", "answer", "rule"]),
          question: z.string().max(400).nullable(),
          text: z.string().max(2000),
        }),
      )
      .max(200),
  }),
  z.strictObject({ op: z.literal("result"), job }),
  z.strictObject({ op: z.literal("stop"), job }),
]);
export type SentMailAction = z.infer<typeof sentMailAction>;

export const sentMailResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("labels"), value: sentMail.mailLabelsSchema }),
  /** `started`: false while that computer already does all the readings it takes at once. */
  z.strictObject({ op: z.literal("learn"), started: z.boolean() }),
  z.strictObject({ op: z.literal("result"), value: sentMail.readingSchema }),
  z.strictObject({ op: z.literal("stop") }),
]);
export type SentMailResult = z.infer<typeof sentMailResult>;

export async function executeSentMail(
  { api }: Pick<HermesHub, "api">,
  profile: string,
  action: SentMailAction,
): Promise<SentMailResult> {
  const { op } = action;
  switch (op) {
    case "labels":
      return { op, value: await sentMail.labels(api, profile, action) };
    case "learn":
      try {
        await sentMail.learn(api, profile, action);
        return { op, started: true };
      } catch (error) {
        if (error instanceof HermesApiError && error.status === 429) return { op, started: false };
        throw error;
      }
    case "result":
      return { op, value: await sentMail.result(api, profile, action.job) };
    case "stop":
      await sentMail.stop(api, profile, action.job);
      return { op };
  }
}
