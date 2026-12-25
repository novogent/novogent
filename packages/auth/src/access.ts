import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import type { BetterAuthOptions } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { and, eq } from "drizzle-orm";

import { grantSoleOwner } from "./bot-access";
import type { AccessErrorCode } from "./codes";
import { checkInvitation, claimInvitation, invitationIdOf, recordInvitee } from "./invitations";
import { ownerCodeMatches } from "./owner-code";
import { openAccount } from "./people";

/** Whether the installation has any account yet; before the first, sign-up creates the owner. */
export async function hasAccount(database: Database): Promise<boolean> {
  const rows = await database.select({ id: user.id }).from(user).limit(1);
  return rows.length > 0;
}

const refuse = (code: AccessErrorCode) =>
  APIError.from("FORBIDDEN", { code, message: `Sign-up refused: ${code}` });

/** What a sign-up may create: the installation's first account, or a member through an invitation. */
export type Admission =
  | { readonly owner: true }
  | { readonly owner: false; readonly invitation: string };

/** What a sign-up request shows for itself: an invitation token, or the installation's owner code. */
export interface SignUpProof {
  /** `null` is a value that cannot be a token. */
  readonly invitation: string | null | undefined;
  readonly ownerCode?: string | undefined;
}

/**
 * Decides, without using anything up, what a sign-up with this proof would create; refuses with an
 * access code otherwise. Where the installation has an owner code (`NOVOGENT_OWNER_CODE`), the
 * first account needs it, so a server reachable from elsewhere before its owner signs up cannot be
 * claimed by whoever finds the address first.
 */
export async function checkAdmission(
  database: Database,
  proof: SignUpProof,
  ownerCode: string | undefined,
): Promise<Admission> {
  const token = proof.invitation;
  if (token === null) throw refuse("INVITATION_INVALID");
  if (token === undefined) {
    if (await hasAccount(database)) throw refuse("SIGN_UP_CLOSED");
    if (ownerCode && !ownerCodeMatches(ownerCode, proof.ownerCode))
      throw refuse("OWNER_CODE_INVALID");
    return { owner: true };
  }
  const checked = await checkInvitation(database, token);
  if (!checked.ok) throw refuse(checked.code);
  return { owner: false, invitation: checked.id };
}

/** How long a first sign-up holds the installation while its account is written. */
export const FIRST_CLAIM_MS = 30_000;

// One server owns a database, so the first sign-up it admitted is remembered here: a second one
// that also finds no account yet is refused instead of becoming an owner beside it.
const firstClaims = new WeakMap<Database, number>();

/**
 * Admits one account: uses up the invitation, or claims the installation while it has no account.
 * Returns whether the account is an owner (a superadmin). A first sign-up that fails after its
 * claim frees the installation again after `FIRST_CLAIM_MS`.
 */
export async function admit(
  database: Database,
  admission: Admission,
  now = Date.now(),
): Promise<boolean> {
  if (admission.owner) {
    if (await hasAccount(database)) throw refuse("SIGN_UP_CLOSED");
    const claimed = firstClaims.get(database);
    if (claimed !== undefined && now - claimed < FIRST_CLAIM_MS) throw refuse("SIGN_UP_CLOSED");
    firstClaims.set(database, now);
    return true;
  }
  const claimed = await claimInvitation(database, admission.invitation);
  if (!claimed.ok) throw refuse(claimed.code);
  return false;
}

/**
 * The invitation token a sign-up request carries in its `invitation` body field: `undefined`
 * when there is none, `null` when the field holds something that cannot be a token.
 */
function invitationIn(body: unknown): string | null | undefined {
  if (typeof body !== "object" || body === null || !("invitation" in body)) return undefined;
  const value = body.invitation;
  if (value === undefined) return undefined;
  return typeof value === "string" && value.length <= 200 ? value : null;
}

/** The sign-up's proof from its body: the `invitation` and `ownerCode` fields. */
function proofIn(body: unknown): SignUpProof {
  const ownerCode =
    typeof body === "object" && body !== null && "ownerCode" in body ? body.ownerCode : undefined;
  return {
    invitation: invitationIn(body),
    ownerCode: typeof ownerCode === "string" && ownerCode.length <= 100 ? ownerCode : undefined,
  };
}

const NAME_MAX = 100;

/**
 * How the server's own notes in a chat open. `labelName` in packages/hermes shows a person of such
 * a name as "Member", so nobody gets one; `sign-up.test.ts` in packages/api holds the two together.
 */
const SERVER_MARK =
  /^(?:Novogent (?:decision|answer|secret|scan|settings|carry|wait|note)\b|User message$|User sent audio|The user sent|Internal notification)/i;

/** Characters a chat's label drops from a name, which would otherwise hide a mark's beginning. */
const UNSHOWN = /[\p{Cs}\p{Co}\p{Cn}[\]|@~\s]+/gu;

/**
 * An account's name on one line. Bots read it inside their instructions, where a line break or
 * hidden text would let it pass for one; better-auth stores any text it is given. The two joiners
 * stay, because names in several scripts are spelled with them.
 */
function nameOf(value: unknown): string {
  const name =
    typeof value === "string"
      ? value
          .replace(/(?![\u200c\u200d])[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ")
          .replace(/\s+/gu, " ")
          .trim()
      : "";
  if (!/[^\u200c\u200d]/u.test(name) || name.length > NAME_MAX)
    throw APIError.from("BAD_REQUEST", {
      code: "NAME_INVALID",
      message: `A name has 1 to ${NAME_MAX} characters`,
    });
  if (SERVER_MARK.test(name.replace(UNSHOWN, " ").trim()))
    throw APIError.from("BAD_REQUEST", {
      code: "NAME_INVALID",
      message: "This name reads as one of Novogent's own notes",
    });
  return name;
}

/**
 * The sign-up rules of an installation: the first account becomes an owner, and every later
 * account needs a pending invitation, which the sign-up uses up. The request hook refuses early,
 * before the password is hashed, the email looked up or a passkey made; the user hook is the rule
 * itself and runs for every account better-auth creates. `admitted` holds the ids of accounts the
 * passkey sign-up (passkeys.ts) already admitted; the user hook lets each of those through once.
 */
export function accessRules(
  database: Database,
  admitted: Set<string>,
  ownerCode: string | undefined,
): Pick<BetterAuthOptions, "hooks" | "databaseHooks"> {
  return {
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const byEmail = ctx.path === "/sign-up/email";
        if (byEmail) await checkAdmission(database, proofIn(ctx.body), ownerCode);
        if (byEmail || ctx.path === "/sign-up/passkey") nameOf(ctx.body?.name);
      }),
    },
    databaseHooks: {
      // Every way to sign in ends in a new session, so a closed account is refused here once.
      session: {
        create: {
          before: async ({ userId }) => {
            const [open] = await database
              .select({ id: user.id })
              .from(user)
              .where(and(eq(user.id, userId), openAccount))
              .limit(1);
            if (!open)
              throw APIError.from("FORBIDDEN", {
                code: "ACCOUNT_CLOSED" satisfies AccessErrorCode,
                message: "An owner closed this account",
              });
          },
        },
      },
      user: {
        create: {
          before: async (account, ctx) => {
            // A sign-up's picture would skip the check settings.setPicture makes.
            const fresh = { ...account, name: nameOf(account.name), image: null };
            if (admitted.delete(account.id)) return { data: fresh };
            const admission = await checkAdmission(database, proofIn(ctx?.body), ownerCode);
            const superadmin = await admit(database, admission);
            return { data: superadmin ? { ...fresh, superadmin: true } : fresh };
          },
          after: async (account, ctx) => {
            const token = invitationIn(ctx?.body);
            const id = token ? await invitationIdOf(database, token) : null;
            if (id) await recordInvitee(database, id, account.id);
            await grantSoleOwner(database);
          },
        },
        // A person's picture changes only through Novogent's settings.setPicture, which checks it is
        // a small raster picture; better-auth's own routes would store any URL every app then loads.
        update: {
          before: async (fields) => {
            if (fields.image !== undefined)
              throw APIError.from("FORBIDDEN", {
                code: "PICTURE_THROUGH_SETTINGS",
                message: "A picture changes through settings.setPicture only",
              });
            return {
              data: fields.name === undefined ? fields : { ...fields, name: nameOf(fields.name) },
            };
          },
        },
      },
    },
  };
}
