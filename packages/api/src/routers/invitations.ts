import {
  checkInvitation,
  createInvitation,
  listInvitations,
  revokeInvitation,
} from "@novogent/auth/invitations";
import { AccessTargetNotFound } from "@novogent/auth/bot-access";
import { z } from "zod";

import { publicProcedure, superadminProcedure } from "../index";
import {
  createdInvitationSchema,
  createInvitationInputSchema,
  invitationIdSchema,
  invitationSchema,
  invitationTokenSchema,
} from "../schemas/access";

/** The newest invitations a list returns; an installation invites a few people, not thousands. */
const LIST_LIMIT = 100;

export const invitationsRouter = {
  /** The invitations of this installation, newest first; tokens are never listed. */
  list: superadminProcedure
    .output(z.array(invitationSchema))
    .handler(({ context }) => listInvitations(context.db, { limit: LIST_LIMIT })),

  /**
   * A new invitation link for one person; its token is returned here and nowhere else. The Bots it
   * gives are a change of access, which an owner makes on their own device (ADR-029).
   */
  create: superadminProcedure
    .input(createInvitationInputSchema)
    .output(createdInvitationSchema)
    .errors({ NOT_FOUND: {}, FORBIDDEN: {} })
    .handler(async ({ context, input, errors }) => {
      if (context.bot && input.bots.length > 0)
        throw errors.FORBIDDEN({
          message: "Only an owner gives access to a Bot, in Organization.",
        });
      try {
        return await createInvitation(context.db, { createdBy: context.person.id, ...input });
      } catch (error) {
        if (error instanceof AccessTargetNotFound) throw errors.NOT_FOUND();
        throw error;
      }
    }),

  /** Stops a pending invitation from working. */
  revoke: superadminProcedure
    .input(z.object({ id: invitationIdSchema }))
    .output(invitationSchema)
    .errors({ NOT_FOUND: {}, INVITATION_NOT_PENDING: { status: 409 } })
    .handler(async ({ context, input, errors }) => {
      const result = await revokeInvitation(context.db, input.id);
      if (result.ok) return result.invitation;
      throw result.reason === "not-found" ? errors.NOT_FOUND() : errors.INVITATION_NOT_PENDING();
    }),

  /** Whether an invitation link can still be used, for the sign-up page it opens. */
  check: publicProcedure
    .input(z.object({ token: invitationTokenSchema }))
    .output(z.object({ expiresAt: z.date() }))
    .errors({
      INVITATION_INVALID: { status: 404 },
      INVITATION_EXPIRED: { status: 410 },
      INVITATION_USED: { status: 410 },
      INVITATION_REVOKED: { status: 410 },
    })
    .handler(async ({ context, input, errors }) => {
      const result = await checkInvitation(context.db, input.token);
      if (!result.ok) throw errors[result.code]();
      return { expiresAt: result.expiresAt };
    }),
};
