import { z } from "zod";

import { appCollectionSchema, appNameSchema } from "./apps";
import { companyChangeSchema } from "./company";
import { groupsEventSchema } from "./groups";
import { accessRequestsSchema } from "./messaging";
import { pageProofIdSchema } from "./pages";
import { callerRosterSchema } from "./roster";

/**
 * One event of `live.watch`, the stream every open app follows: the person's roster, their list
 * of groups, a company record that changed, a collection of an app open to them whose records changed, a Bot's page that waits for an app of this person to
 * draw it (`pages.proof`), or (for the superadmin) everyone waiting to message a Bot, `null` while
 * Hermes cannot be read.
 */
export const liveEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("roster"), roster: callerRosterSchema }),
  z.object({ type: z.literal("groups"), groups: groupsEventSchema }),
  companyChangeSchema.extend({ type: z.literal("company") }),
  z.object({
    type: z.literal("appRecords"),
    app: appNameSchema,
    collection: appCollectionSchema,
  }),
  z.object({ type: z.literal("menu") }),
  z.object({ type: z.literal("proof"), id: pageProofIdSchema }),
  z.object({ type: z.literal("requests"), requests: accessRequestsSchema.nullable() }),
]);
export type LiveEvent = z.infer<typeof liveEventSchema>;
