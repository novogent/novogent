import { z } from "zod";

import { botIdSchema } from "./bots";
import { GROUP_ID_PATTERN } from "./group-id.ts";
import { TOPIC_ID_PATTERN } from "./topic-id";

/** A conversation with chosen participants: a group's id, or a shared topic's session. */
export const sharedIdSchema = z.union([
  z.string().regex(GROUP_ID_PATTERN),
  z.string().regex(TOPIC_ID_PATTERN),
]);

export const participantSchema = z.object({ id: z.string(), name: z.string() });
export type Participant = z.infer<typeof participantSchema>;

/** Who reads a conversation now. */
export const audienceSchema = z.object({
  people: z.array(participantSchema),
  /** The participant who may take others out and delete the conversation. */
  host: z.string().nullable(),
  /** Names this set of readers; a message carries it, so it reaches nobody its writer did not see. */
  revision: z.string(),
});
export type Audience = z.infer<typeof audienceSchema>;

/** The `revision` of the readers a message was written for. */
export const audienceRevisionSchema = z.string().max(64);

/** The people picked for a new conversation, besides whoever starts it. */
export const PEOPLE_MAX = 50;
export const pickedPeopleSchema = z.array(z.string().min(1).max(200)).max(PEOPLE_MAX);

export const pickedBotsSchema = z.array(botIdSchema).min(1).max(6);
