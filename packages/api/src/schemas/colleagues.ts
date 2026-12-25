import { z } from "zod";

import { COMPANY_BOT_ID } from "./bot-id.ts";
import { participantSchema } from "./participant.ts";
import { TOPIC_ID_PATTERN } from "./topic-id.ts";

/** How many colleagues one request goes to. */
export const COLLEAGUES_MAX = 50;
/** How many requests one person may have open at a time. */
export const REQUESTS_MAX = 20;
export const REQUEST_TITLE_MAX = 160;
export const REQUEST_PROMPT_MAX = 4000;
export const ANSWER_MAX = 20_000;
export const DECLINE_MAX = 500;
/** What a Bot takes in one message, less what the server adds to it. */
export const WRITE_UP_MAX = 90_000;
/** The soonest and the furthest a request may be due. */
export const DUE_MIN_MS = 15 * 60_000;
export const DUE_MAX_MS = 90 * 86_400_000;
/** Whoever has not answered is reminded this long before, */
export const REMIND_BEFORE_MS = 86_400_000;
/** unless the request came less than this long before the reminder. */
export const REMIND_AFTER_MS = 12 * 3_600_000;
/** How long a request nobody settled still stands under For you after its time. */
export const LATE_MS = 7 * 86_400_000;

const idSchema = z.string().min(1).max(64);

export const askColleaguesSchema = z.object({
  /** The colleagues by the ids `colleagues.people` lists. */
  people: z.array(idSchema).min(1).max(COLLEAGUES_MAX),
  /** What is wanted from each of them, in a line: "Your sales figures for November". */
  title: z.string().trim().min(1).max(REQUEST_TITLE_MAX),
  /**
   * What each colleague's own Bot does for it, complete: it reads nothing else. They see it and may
   * change it first.
   */
  prompt: z.string().trim().min(1).max(REQUEST_PROMPT_MAX),
  /** ISO 8601 with its offset, from 15 minutes to 90 days on. A reminder goes out a day before. */
  due: z.iso.datetime({ offset: true }),
});

/** Where a colleague stands. `gone`: their account was closed before they answered. */
export const colleagueStateSchema = z.enum(["waiting", "accepted", "answered", "declined", "gone"]);
export type ColleagueState = z.infer<typeof colleagueStateSchema>;

const requestSchema = z.object({
  id: idSchema,
  title: z.string(),
  prompt: z.string(),
  /** Epoch ms, as every time here. */
  due: z.number(),
  at: z.number(),
});

export const colleagueAnswerSchema = z.object({
  person: participantSchema,
  state: colleagueStateSchema,
  /** What they sent: their answer, or a word with a no. A Bot gets null, and reads only the state. */
  text: z.string().nullable(),
  /** When they answered or said no. */
  at: z.number().nullable(),
});
export type ColleagueAnswer = z.infer<typeof colleagueAnswerSchema>;

/** A request the caller made, with where each colleague stands. */
export const sentRequestSchema = requestSchema.extend({
  withdrawn: z.boolean(),
  answers: z.array(colleagueAnswerSchema),
});
export type SentRequest = z.infer<typeof sentRequestSchema>;

/** A request somebody made of the caller, with the caller's own answer to it. */
export const receivedRequestSchema = requestSchema.extend({
  from: participantSchema,
  state: colleagueStateSchema.exclude(["gone"]),
  /** The Bot the caller chose and their topic with it. */
  botId: z.string().nullable(),
  topic: z.string().nullable(),
  /** What the caller sent, or the words of an answer they took back, which nobody else reads. */
  text: z.string().nullable(),
});
export type ReceivedRequest = z.infer<typeof receivedRequestSchema>;

export const requestRefSchema = z.object({ id: idSchema });
/** `withdrawn` false brings a withdrawn request back. */
export const withdrawRequestSchema = requestRefSchema.extend({
  withdrawn: z.boolean().default(true),
});
export const acceptRequestSchema = requestRefSchema.extend({
  botId: z.string().regex(COMPANY_BOT_ID),
  topic: z.string().regex(TOPIC_ID_PATTERN),
});
export const shareAnswerSchema = requestRefSchema.extend({
  text: z.string().trim().min(1).max(ANSWER_MAX),
});
export const declineRequestSchema = requestRefSchema.extend({
  text: z.string().trim().max(DECLINE_MAX).optional(),
});
