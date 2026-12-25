import { z } from "zod";

import type { HermesApi } from "./api";
import { modelCallUsageSchema } from "./memory-model";
import { PLUGIN } from "./plugin-links";

// Learning how a person answers from mail they sent, done by Novogent's Hermes plugin next to the
// connected account. Hermes's own reading of an app runs in a chat, whose transcript would keep the
// mail and whose Bot, not the code, would decide when to stop.

/** The plugin starts a reading and answers at once; reading the labels is one call to the app. */
const LABELS_TIMEOUT_MS = 100_000;

/** Which connected account is read: its name, or null for the only one, which has none. */
export interface SentMailbox {
  alias: string | null;
}

/**
 * Why a reading brought nothing. `account`: another account answered than the one asked for;
 * `signedOut`: the Bot's model service has no sign-in for calls outside a chat.
 */
export const readingTroubleSchema = z.enum([
  "signIn",
  "unreadable",
  "account",
  "signedOut",
  "model",
]);
export type ReadingTrouble = z.infer<typeof readingTroubleSchema>;

export const mailLabelsSchema = z.object({
  trouble: readingTroubleSchema.nullable(),
  labels: z.array(z.object({ id: z.string(), name: z.string() })),
});

/** The plugin cuts by characters, and one of them can count as two here. */
export const learnedItemSchema = z.object({
  kind: z.enum(["tone", "answer", "rule"]),
  question: z.string().max(400).nullable(),
  text: z.string().min(1).max(2000),
  times: z.number().int().positive(),
});
export type LearnedItem = z.infer<typeof learnedItemSchema>;

const usedSchema = z
  .object({ service: z.string(), model: z.string(), usage: modelCallUsageSchema })
  .nullable();

export const readingSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("reading") }),
  /** Hermes restarted, or nobody asked for the result in time. */
  z.object({ state: z.literal("gone") }),
  z.object({ state: z.literal("failed"), reason: readingTroubleSchema, used: usedSchema }),
  z.object({
    state: z.literal("done"),
    threads: z.array(z.string()),
    more: z.boolean(),
    items: z.array(learnedItemSchema),
    used: usedSchema,
  }),
]);
export type Reading = z.infer<typeof readingSchema>;

export interface ReadingAsked extends SentMailbox {
  job: string;
  /** One of the two: a label's id, or a search in the mail service's own words. */
  label: string | null;
  search: string | null;
  /** The oldest answer that counts, in seconds since 1970. */
  after: number;
  most: number;
  seen: string[];
  known: { kind: LearnedItem["kind"]; question: string | null; text: string }[];
}

type Api = Pick<HermesApi, "request">;
const path = (name: string) => `/api/plugins/${PLUGIN}/sent-mail/${name}`;

export const labels = (api: Api, profile: string, { alias }: SentMailbox) =>
  api.request("POST", path("labels"), {
    body: { profile, alias },
    schema: mailLabelsSchema,
    timeoutMs: LABELS_TIMEOUT_MS,
  });

/** Starts a reading; the same `job` asked twice starts one. */
export const learn = (api: Api, profile: string, asked: ReadingAsked) =>
  api.request("POST", path("learn"), {
    body: { profile, ...asked },
    schema: z.object({ job: z.string() }),
  });

export const result = (api: Api, profile: string, job: string): Promise<Reading> =>
  api.request("POST", path("result"), { body: { profile, job }, schema: readingSchema });

/** Ends a reading, or drops its result once it is kept. */
export const stop = (api: Api, profile: string, job: string) =>
  api.request("POST", path("stop"), {
    body: { profile, job },
    schema: z.object({ stopped: z.boolean() }),
  });
