import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { botRightsSchema } from "./company.ts";
import { permissionsSchema } from "./people.ts";

// A constants-only module: it imports nothing, so clients may load it with the schemas.
export {
  ACCESS_ERROR_CODES,
  type AccessErrorCode,
  addressProofText,
  endProofText,
  DESKTOP_CLIENT_ID,
  PHONE_CLIENT_ID,
} from "@novogent/auth/codes";

/** Where a container keeps the company's data: `lost` when a new container would not have it. */
export const dataFolderSchema = z.enum(["kept", "lost", "unknown"]);
export type DataFolder = z.infer<typeof dataFolderSchema>;

/**
 * What this installation lets a visitor do now: create the first account (which becomes the
 * superadmin) or only accept an invitation; whether that first account needs the owner code the
 * installer printed; and whether the signed-in caller is a superadmin, with what they may do in the company beside their
 * Bots. The versions let a phone
 * app, which updates on its own schedule, tell whether it and this server fit (`appFit` in core).
 * `dataFolder` is there only for the first account of a server in a container, which cannot tell a
 * new installation from one whose data is not connected.
 */
export const accessStatusSchema = z.object({
  signUp: z.enum(["owner", "invitation"]),
  ownerCode: z.boolean(),
  superadmin: z.boolean(),
  permissions: permissionsSchema,
  version: z.string(),
  oldestApp: z.string(),
  dataFolder: dataFolderSchema.optional(),
});
export type AccessStatus = z.infer<typeof accessStatusSchema>;

/** The `<id>.<secret>` token of an invitation link; checked against the database, not here. */
export const invitationTokenSchema = z.string().min(1).max(200);

export const invitationIdSchema = z.string().regex(/^[A-Za-z0-9_-]{22}$/);

/** What an invitation gives on one Bot. */
export const invitedBotSchema = z.object({ botId: botIdSchema, rights: botRightsSchema });
export type InvitedBot = z.infer<typeof invitedBotSchema>;

export const invitationSchema = z.object({
  id: invitationIdSchema,
  label: z.string().nullable(),
  bots: z.array(invitedBotSchema),
  primaryBot: botIdSchema.nullable(),
  status: z.enum(["pending", "used", "expired", "revoked"]),
  createdAt: z.date(),
  expiresAt: z.date(),
  usedAt: z.date().nullable(),
  usedBy: z.object({ name: z.string(), email: z.string() }).nullable(),
  revokedAt: z.date().nullable(),
});
export type Invitation = z.infer<typeof invitationSchema>;

/**
 * Whom the link is for, the Bots their account gets, and which of those opens first for them: only
 * one they may talk to, and none leaves the choice to them.
 */
export const createInvitationInputSchema = z
  .object({
    label: z.string().trim().max(80).optional(),
    bots: z.array(invitedBotSchema).max(1000).default([]),
    primaryBot: botIdSchema.nullable().default(null),
  })
  .refine(({ bots }) => new Set(bots.map(({ botId }) => botId)).size === bots.length, {
    message: "A Bot is named once",
    path: ["bots"],
  })
  .refine(({ bots }) => bots.every(({ rights }) => Object.values(rights).some(Boolean)), {
    message: "A named Bot needs a right",
    path: ["bots"],
  })
  .refine(
    ({ bots, primaryBot }) =>
      primaryBot === null ||
      bots.some(({ botId, rights }) => botId === primaryBot && rights.message),
    { message: "The first Bot is one the person may talk to", path: ["primaryBot"] },
  );

/** A new invitation with its token, the only time the token leaves the server. */
export const createdInvitationSchema = z.object({
  invitation: invitationSchema,
  token: invitationTokenSchema,
});
