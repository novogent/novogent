import { appModel, HermesApiError, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { APP_ASK_MAX, APP_TITLE_MAX, askSchemaSchema } from "../schemas/apps";

/** An app's question, run on the home of the app's Bot, which holds its model's sign-in. */
export const appAskAction = z.strictObject({
  op: z.literal("ask"),
  title: z.string().min(1).max(APP_TITLE_MAX),
  prompt: z.string().min(1).max(APP_ASK_MAX),
  schema: askSchemaSchema.optional(),
});
export type AppAskAction = z.infer<typeof appAskAction>;

export const appAskResult = z.discriminatedUnion("ok", [
  z.strictObject({ op: z.literal("ask"), ok: z.literal(true), answer: appModel.appAnswerSchema }),
  /** `signedOut`: the Bot's model has no sign-in Hermes can use outside a chat. */
  z.strictObject({
    op: z.literal("ask"),
    ok: z.literal(false),
    reason: z.enum(["signedOut", "busy", "failed"]),
  }),
]);
export type AppAskResult = z.infer<typeof appAskResult>;

export async function executeAppAsk(
  hub: Pick<HermesHub, "api">,
  profile: string,
  { op, ...question }: AppAskAction,
): Promise<AppAskResult> {
  try {
    return { op, ok: true, answer: await appModel.ask(hub.api, profile, question) };
  } catch (error) {
    if (!(error instanceof HermesApiError)) throw error;
    const reason = error.status === 409 ? "signedOut" : error.status === 429 ? "busy" : "failed";
    return { op, ok: false, reason };
  }
}
