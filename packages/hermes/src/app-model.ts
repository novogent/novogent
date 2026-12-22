import { z } from "zod";

import type { HermesApi } from "./api";
import { modelCallUsageSchema } from "./memory-model";
import { PLUGIN } from "./plugin-links";

// A question an app's page asks (ADR-028), answered by Novogent's Hermes plugin on the model of the
// app's Bot. Hermes's own one-shot call reports no usage, which the app's daily limits need.

/** The plugin stops its own call at 90 s. */
const ASK_TIMEOUT_MS = 100_000;

export const appAnswerSchema = z.object({
  text: z.string(),
  /** The answer reached the length a call may have and stops there. */
  cut: z.boolean(),
  /** The Bot's model service as Hermes names it, `auto` where it leaves the choice to Hermes. */
  service: z.string(),
  model: z.string(),
  usage: modelCallUsageSchema,
});
export type AppAnswer = z.infer<typeof appAnswerSchema>;

export interface AppQuestion {
  /** The app's title, which the model is told it answers. */
  title: string;
  prompt: string;
  /** A JSON Schema the answer is asked to meet; the caller checks that it does. */
  schema?: Record<string, unknown>;
}

/** Asks the model of the Bot in `profile` one question, with no tools and none of its memory. */
export const ask = (
  api: Pick<HermesApi, "request">,
  profile: string,
  { title, prompt, schema }: AppQuestion,
): Promise<AppAnswer> =>
  api.request("POST", `/api/plugins/${PLUGIN}/app-model/ask`, {
    body: { profile, title, prompt, ...(schema ? { answer_schema: schema } : {}) },
    schema: appAnswerSchema,
    timeoutMs: ASK_TIMEOUT_MS,
  });
