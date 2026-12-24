import {
  checkInvitation,
  createInvitation,
  listInvitations,
  revokeInvitation,
} from "@novogent/auth/invitations";
import { AccessTargetNotFound } from "@novogent/auth/bot-access";
import { z } from "zod";

import { onOwnDevice } from "../access/own-device";
import { personProcedure, publicProcedure, type Caller } from "../index";
import {
  createdInvitationSchema,
  createInvitationInputSchema,
  invitationIdSchema,
  invitationSchema,
  invitationTokenSchema,
} from "../schemas/access";

/** The newest invitations a list returns; an installation invites a few people, not thousands. */
const LIST_LIMIT = 100;

/** Whose invitations the caller reads and revokes: everyone's for an owner, else their own. */
const madeBy = ({ access }: Pick<Caller, "access">) =>
  access.owner ? undefined : access.requirePerson().id;

export const invitationsRouter = {
  /**
   * The invitations of this installation for an owner, and anyone else's own, newest first; tokens
   * are never listed.
   */
  list: personProcedure
    .output(z.array(invitationSchema))
    .handler(({ context }) =>
      listInvitations(context.db, { limit: LIST_LIMIT, createdBy: madeBy(context) }),
    ),

  /**
   * A new invitation link for one person; its token is returned here and nowhere else. Whoever
   * holds the token opens an account, so a person makes it on their own device and no Bot reads it.
   * It gives no right its maker does not have.
   */
  create: personProcedure
    .use(onOwnDevice("/people"))
    .input(createInvitationInputSchema)
    .output(createdInvitationSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      try {
        return await createInvitation(context.db, { createdBy: context.person.id, ...input });
      } catch (error) {
        if (error instanceof AccessTargetNotFound) throw errors.NOT_FOUND();
        throw error;
      }
    }),

  /** Stops a pending invitation from working. */
  revoke: personProcedure
    .input(z.object({ id: invitationIdSchema }))
    .output(invitationSchema)
    .errors({ NOT_FOUND: {}, INVITATION_NOT_PENDING: { status: 409 } })
    .handler(async ({ context, input, errors }) => {
      const result = await revokeInvitation(context.db, input.id, {
        createdBy: madeBy(context),
      });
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
