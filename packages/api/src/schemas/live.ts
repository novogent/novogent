import { z } from "zod";

import { appCollectionSchema, appNameSchema } from "./apps.ts";
import { callNoteSchema, ringingCallSchema } from "./calls.ts";
import { companyChangeSchema } from "./company.ts";
import { groupsEventSchema } from "./groups.ts";
import { accessRequestsSchema } from "./messaging.ts";
import { pageProofIdSchema } from "./pages.ts";
import { callerRosterSchema } from "./roster.ts";
import { seenMarksSchema } from "./seen.ts";

/**
 * One event of `live.watch`, the stream every open app follows: the person's roster, their list
 * of groups, a company record that changed, a collection of an app open to them whose records changed, a Bot's page that waits for an app of this person to
 * draw it (`pages.proof`), a Bot calling them, or (for the superadmin) everyone waiting to message a
 * Bot, `null` while Hermes cannot be read.
 */
export const liveEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("roster"), roster: callerRosterSchema }),
  z.object({ type: z.literal("groups"), groups: groupsEventSchema }),
  /** How far this person read each conversation, first and again on every change. */
  z.object({ type: z.literal("seen"), marks: seenMarksSchema }),
  companyChangeSchema.extend({ type: z.literal("company") }),
  z.object({
    type: z.literal("appRecords"),
    app: appNameSchema,
    collection: appCollectionSchema,
  }),
  z.object({ type: z.literal("menu") }),
  z.object({ type: z.literal("proof"), id: pageProofIdSchema }),
  z.object({ type: z.literal("requests"), requests: accessRequestsSchema.nullable() }),
  /** The Bot calling this person now; null once the call is settled, and first when none rings. */
  z.object({ type: z.literal("call"), call: ringingCallSchema.nullable() }),
  /** The desktop app's own note of a call nobody took or a rule held back; browsers get a push. */
  z.object({ type: z.literal("callNote"), note: callNoteSchema }),
]);
export type LiveEvent = z.infer<typeof liveEventSchema>;
