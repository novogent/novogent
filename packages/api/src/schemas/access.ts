import { z } from "zod";

// A constants-only module: it imports nothing, so clients may load it with the schemas.
export { ACCESS_ERROR_CODES, type AccessErrorCode, DESKTOP_CLIENT_ID } from "@novogent/auth/codes";

/**
 * What this installation lets a visitor do now: create the first account (which becomes the
 * superadmin) or only accept an invitation; whether that first account needs the owner code the
 * installer printed; and whether the signed-in caller is the superadmin.
 */
export const accessStatusSchema = z.object({
  signUp: z.enum(["owner", "invitation"]),
  ownerCode: z.boolean(),
  superadmin: z.boolean(),
});
export type AccessStatus = z.infer<typeof accessStatusSchema>;

/** The `<id>.<secret>` token of an invitation link; checked against the database, not here. */
export const invitationTokenSchema = z.string().min(1).max(200);

export const invitationIdSchema = z.string().regex(/^[A-Za-z0-9_-]{22}$/);

export const invitationSchema = z.object({
  id: invitationIdSchema,
  label: z.string().nullable(),
  status: z.enum(["pending", "used", "expired", "revoked"]),
  createdAt: z.date(),
  expiresAt: z.date(),
  usedAt: z.date().nullable(),
  usedBy: z.object({ name: z.string(), email: z.string() }).nullable(),
  revokedAt: z.date().nullable(),
});
export type Invitation = z.infer<typeof invitationSchema>;

export const createInvitationInputSchema = z.object({
  label: z.string().trim().max(80).optional(),
});

/** A new invitation with its token, the only time the token leaves the server. */
export const createdInvitationSchema = z.object({
  invitation: invitationSchema,
  token: invitationTokenSchema,
});
