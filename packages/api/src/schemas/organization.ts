import { z } from "zod";

import { memberKeepsSchema, memberKeySchema, memberTitleSchema } from "./company.ts";
import { pictureSchema } from "./picture.ts";

export {
  MEMBER_KEEPS_MAX,
  memberKeepsSchema,
  memberKeySchema,
  memberTitleSchema,
  memberValuesSchema,
} from "./company.ts";
export type { MemberValues } from "./company.ts";

/**
 * One member of the organization chart: a person with their account's name and the title set
 * here, or a Bot with its name and its profile's description as its title.
 */
export const orgMemberSchema = z.object({
  key: memberKeySchema,
  kind: z.enum(["person", "bot"]),
  /** The user ID or the company Bot ID. */
  ref: z.string(),
  name: z.string(),
  title: z.string().nullable(),
  /** The member this one reports to; null at the top of the chart. */
  reportsTo: memberKeySchema.nullable(),
  /** What a Bot keeps for the company, its directory entry; null for a person. */
  keeps: z.string().nullable(),
  /** An owner of the installation, for a person. */
  superadmin: z.boolean(),
  /** A person's own picture (settings.setPicture); null for a Bot, which shows its face. */
  picture: pictureSchema.nullable(),
});
export type OrgMember = z.infer<typeof orgMemberSchema>;

export const organizationSchema = z.object({
  members: z.array(orgMemberSchema),
  /**
   * The members who lead a team: someone a Bot reports to, directly or through others. Each team
   * has a budget of its own and, while memory is on, a memory its Bots read.
   */
  teams: z.array(memberKeySchema),
  /** False when at least one home is unavailable. Its last verified members remain visible. */
  botsRead: z.boolean(),
  /** Whether the signed-in person may change titles and reporting lines (the superadmin). */
  canEdit: z.boolean(),
});
export type Organization = z.infer<typeof organizationSchema>;

/**
 * Sets a member's place: who they report to (null for nobody), for a person their title, and for
 * a Bot what it keeps. A Bot's title is its profile description, edited on the Bot's own page.
 */
export const setMemberInputSchema = z.object({
  key: memberKeySchema,
  title: memberTitleSchema.nullable().optional(),
  reportsTo: memberKeySchema.nullable(),
  keeps: memberKeepsSchema.nullable().optional(),
});
export type SetMemberInput = z.infer<typeof setMemberInputSchema>;

/**
 * Hands the team `from` leads to `to`: those who report to `from` report to `to`, `to` takes the
 * place of `from` in the chart unless it is above it, and the team's budget and memory move along.
 */
export const handOverInputSchema = z.object({ from: memberKeySchema, to: memberKeySchema });
export type HandOverInput = z.infer<typeof handOverInputSchema>;

/** What a hand-over moved, and what it could not. */
export const handOverResultSchema = z.object({
  /** Members whose line now runs to the new lead, the new lead's own included. */
  lines: z.number().int().nonnegative(),
  /** `moved`: the team budget went to the new lead; `kept`: both had one and both stay. */
  budget: z.enum(["moved", "kept", "none"]),
  /** Facts moved from the old team's memory to the new one's. */
  facts: z.number().int().nonnegative(),
  /** Facts left in the old team's memory because memory could not be reached; a new hand-over moves them. */
  factsLeft: z.number().int().nonnegative(),
  /** `off`: memory is off, so the old team's memory stays where it is until a hand-over while it is on. */
  memory: z.enum(["on", "off"]),
  chart: organizationSchema,
});
export type HandOverResult = z.infer<typeof handOverResultSchema>;
