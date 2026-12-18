import { randomBytes } from "node:crypto";

import type { GenericEndpointContext } from "@better-auth/core";
import { BASE_ERROR_CODES } from "@better-auth/core/error";
import { getAuthenticatorName, passkey } from "@better-auth/passkey";
import type { Database } from "@novogent/db";
import { generateId, type BetterAuthPlugin } from "better-auth";
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import z from "zod";

import { admit, checkAdmission, type Admission } from "./access";
import { recordInvitee } from "./invitations";

/** How long a passkey sign-up may take from the form to the finished passkey prompt. */
const SIGN_UP_TICKET_LIFETIME_MS = 10 * 60 * 1000;

const ticketKey = (ticket: string) => `novogent-passkey-sign-up:${ticket}`;

const TICKET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** A pending passkey sign-up. It holds the invitation's id, never its secret. */
const pendingSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  email: z.string().min(3),
  admission: z.union([
    z.object({ owner: z.literal(true) }),
    z.object({ owner: z.literal(false), invitation: z.string().min(1) }),
  ]),
});

type Pending = z.infer<typeof pendingSchema>;

const signUpBodySchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.email().max(254),
  invitation: z.string().max(200).optional(),
  ownerCode: z.string().max(100).optional(),
});

const ticketInvalid = () =>
  APIError.from("BAD_REQUEST", {
    code: "SIGN_UP_TICKET_INVALID",
    message: "The sign-up has expired or was already finished; start it again.",
  });

/**
 * Passkey sign-in and passkey-first accounts. A sign-up starts at `POST /sign-up/passkey` with the
 * name, email and invitation, which the sign-up rules check without using anything up; the answer
 * is a ticket the client passes as the registration `context`. The account is created only after
 * the passkey prompt succeeds, which is when the invitation is used up. The invitation never
 * travels in a URL, because the server logs request paths with their query.
 */
export function passkeys(
  database: Database,
  admitted: Set<string>,
  ownerCode: string | undefined,
): BetterAuthPlugin[] {
  /** The pending sign-up a ticket names; `take` uses the ticket up, so it finishes one account. */
  const pendingSignUp = async (
    ctx: GenericEndpointContext,
    ticket: string | null | undefined,
    take: boolean,
  ): Promise<Pending> => {
    if (!ticket || !TICKET_PATTERN.test(ticket)) throw ticketInvalid();
    const adapter = ctx.context.internalAdapter;
    const row = take
      ? await adapter.consumeVerificationValue(ticketKey(ticket))
      : await adapter.findVerificationValue(ticketKey(ticket));
    if (!row || row.expiresAt.getTime() <= Date.now()) throw ticketInvalid();
    const parsed = pendingSchema.safeParse(JSON.parse(row.value));
    if (!parsed.success) throw ticketInvalid();
    return parsed.data;
  };

  const signUp: BetterAuthPlugin = {
    id: "novogent-passkey-sign-up",
    endpoints: {
      startPasskeySignUp: createAuthEndpoint(
        "/sign-up/passkey",
        { method: "POST", body: signUpBodySchema },
        async (ctx) => {
          const admission: Admission = await checkAdmission(
            database,
            { invitation: ctx.body.invitation, ownerCode: ctx.body.ownerCode },
            ownerCode,
          );
          const email = ctx.body.email.toLowerCase();
          if (await ctx.context.internalAdapter.findUserByEmail(email))
            throw APIError.from("UNPROCESSABLE_ENTITY", {
              code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
              message: "An account with this email exists.",
            });
          const ticket = randomBytes(32).toString("base64url");
          const pending: Pending = { id: generateId(), name: ctx.body.name, email, admission };
          await ctx.context.internalAdapter.createVerificationValue({
            identifier: ticketKey(ticket),
            value: JSON.stringify(pending),
            expiresAt: new Date(Date.now() + SIGN_UP_TICKET_LIFETIME_MS),
          });
          return ctx.json({ ticket });
        },
      ),
    },
    hooks: {
      before: [
        {
          // Adding a passkey to a signed-in account needs a recent sign-in, as better-auth asks
          // when registration requires a session; a stolen old session cannot add its own key.
          matcher: (ctx) => ctx.path === "/passkey/generate-register-options",
          handler: createAuthMiddleware(async (ctx) => {
            const session = await getSessionFromCtx(ctx);
            if (!session) return;
            const freshAge = ctx.context.sessionConfig.freshAge * 1000;
            if (freshAge !== 0 && Date.now() - session.session.createdAt.getTime() >= freshAge)
              throw APIError.from("FORBIDDEN", BASE_ERROR_CODES.SESSION_NOT_FRESH);
          }),
        },
        {
          // A person cannot remove their last way in: the only passkey of an account without a
          // password. This is the lock-out rule, not a confirmation.
          matcher: (ctx) => ctx.path === "/passkey/delete-passkey",
          handler: createAuthMiddleware(async (ctx) => {
            const session = await getSessionFromCtx(ctx);
            if (!session) return;
            const userId = session.user.id;
            const credential = await ctx.context.internalAdapter.findCredentialAccount(userId);
            if (credential?.password) return;
            const keys = await ctx.context.adapter.count({
              model: "passkey",
              where: [{ field: "userId", value: userId }],
            });
            if (keys <= 1)
              throw APIError.from("BAD_REQUEST", {
                code: "LAST_WAY_IN",
                message: "Add a password or another passkey before removing this one.",
              });
          }),
        },
      ],
    },
  };

  // No fixed site: better-auth takes the relying party from the request's base URL, the trusted
  // address Novogent was opened at, and accepts a ceremony only from that origin or one the trusted
  // origins list exactly. A passkey made on any other page is refused.
  const plugin = passkey({
    rpName: "Novogent",
    authenticatorSelection: { residentKey: "required", userVerification: "preferred" },
    registration: {
      requireSession: false,
      resolveUser: async ({ ctx, context }) => {
        const pending = await pendingSignUp(ctx, context, false);
        return { id: pending.id, name: pending.email, displayName: pending.name };
      },
      afterVerification: async ({ ctx, user, context, verification }) => {
        // Where the passkey lives ("iCloud Keychain"), when the authenticator says; many do not.
        const name = getAuthenticatorName(verification.registrationInfo?.aaguid);
        // A signed-in person adding a passkey to their own account: nothing to create.
        if (await getSessionFromCtx(ctx)) return name ? { name } : undefined;
        const pending = await pendingSignUp(ctx, context, true);
        if (pending.id !== user.id) throw ticketInvalid();
        const superadmin = await admit(database, pending.admission);
        admitted.add(pending.id);
        try {
          await ctx.context.internalAdapter.createUser(
            {
              id: pending.id,
              name: pending.name,
              email: pending.email,
              emailVerified: false,
              ...(superadmin ? { superadmin: true } : {}),
            },
            { method: "passkey" },
          );
        } finally {
          admitted.delete(pending.id);
        }
        if (!pending.admission.owner)
          await recordInvitee(database, pending.admission.invitation, pending.id);
        return name ? { userId: pending.id, name } : { userId: pending.id };
      },
    },
  });

  return [signUp, plugin];
}
