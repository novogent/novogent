import { topicIdSchema } from "../schemas/topics";
import { teammates, type HermesHub } from "@novogent/hermes";
import { z } from "zod";
import { COMPANY_BOT_ID, PROFILE_NAME_PATTERN } from "../schemas/bot-id";

const delivery = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{32}$/),
  message: z.string().min(1).max(9000),
  from: z.strictObject({
    profile: z.union([z.string().regex(PROFILE_NAME_PATTERN), z.string().regex(COMPANY_BOT_ID)]),
    handle: z.string().min(1).max(500),
  }),
});
export const teammateAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("origin"), session: z.string().min(1).max(200) }),
  z.strictObject({ op: z.literal("canonical"), session: z.string().min(1).max(512) }),
  /** `topic` is a person's own conversation; null is the Bot Chat. */
  z.strictObject({ op: z.literal("relay"), delivery, topic: topicIdSchema.nullable() }),
  z.strictObject({
    op: z.literal("asked"),
    sessions: z.array(teammates.askedSessionSchema).max(teammates.ASKED_SESSIONS),
  }),
]);
export const teammateResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("origin"), topic: topicIdSchema.nullable() }),
  z.strictObject({ op: z.literal("canonical"), main: z.boolean() }),
  z.strictObject({ op: z.literal("relay"), receipt: teammates.relayReceiptSchema.strict() }),
  z.strictObject({ op: z.literal("asked"), asked: z.array(teammates.askedSchema.strict()) }),
]);
export type TeammateAction = z.infer<typeof teammateAction>;
export type TeammateResult = z.infer<typeof teammateResult>;

export async function executeTeammate(
  hub: HermesHub,
  profile: string,
  action: TeammateAction,
): Promise<TeammateResult> {
  const bot = hub.bot(profile);
  const { op } = action;
  if (op === "origin") {
    return { op, topic: await bot.topicOf(action.session) };
  }
  if (op === "canonical") {
    const chat = await bot.openBotChat();
    return {
      op,
      main: action.session === chat.sessionId || action.session === chat.storedSessionId,
    };
  }
  if (op === "asked") {
    return { op, asked: await teammates.askedIn(hub, profile, action.sessions) };
  }
  const receipt = action.topic
    ? await bot.relayTo(action.topic, action.delivery)
    : await bot.relayDelivery(action.delivery);
  return { op, receipt };
}
