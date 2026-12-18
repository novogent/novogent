import { z } from "zod";

import { companyChangeSchema } from "./company";
import { groupsEventSchema } from "./groups";
import { accessRequestsSchema } from "./messaging";
import { rosterSchema } from "./roster";

/**
 * One event of `live.watch`, the stream every open app follows: the whole roster, the whole list
 * of groups, a company record that changed, or (for the superadmin) everyone waiting to message a
 * Bot, `null` while Hermes cannot be read.
 */
export const liveEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("roster"), roster: rosterSchema }),
  z.object({ type: z.literal("groups"), groups: groupsEventSchema }),
  companyChangeSchema.extend({ type: z.literal("company") }),
  z.object({ type: z.literal("requests"), requests: accessRequestsSchema.nullable() }),
]);
export type LiveEvent = z.infer<typeof liveEventSchema>;
