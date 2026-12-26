import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { GROUP_ID_PATTERN } from "./group-id.ts";
import { participantSchema } from "./participant.ts";
import { TOPIC_ID_PATTERN } from "./topic-id.ts";

/** A conversation with chosen participants: a group's id, or a shared topic's session. */
export const sharedIdSchema = z.union([
  z.string().regex(GROUP_ID_PATTERN),
  z.string().regex(TOPIC_ID_PATTERN),
]);

/** Who reads a conversation now. */
export const audienceSchema = z.object({
  people: z.array(
    participantSchema.extend({
      /**
       * When somebody who was not there from the start came in (ms), and who added them; null when
       * they came in with their access to the Bot.
       */
      joined: z.object({ at: z.number(), by: z.string().nullable() }).optional(),
    }),
  ),
  /** Whoever may share the Bot later reads it too, from its first message on. */
  everyone: z.boolean(),
  /** The participant who may add people, take others out and delete the conversation. */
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
