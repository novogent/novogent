import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import type { Database } from "@novogent/db";
import { personPermission } from "@novogent/db/schema/access";
import { user } from "@novogent/db/schema/auth";
import { invitation, type InvitedBot } from "@novogent/db/schema/invitations";
import { and, eq, gt, inArray, isNotNull, isNull, or } from "drizzle-orm";

import {
  AccessTargetNotFound,
  commonRights,
  grantInvited,
  readRights,
  sameRights,
} from "./bot-access";
import type { AccessErrorCode } from "./codes";
import { openAccount } from "./people";

/**
 * How long an invitation link works. better-auth's organization invitations default to 48 hours
 * too; whoever holds the link gets the Bots it names, so a leaked link should stop working soon, and the superadmin
 * can make a new link at any time.
 */
export const INVITATION_LIFETIME_MS = 48 * 60 * 60 * 1000;

/** An invitation token is `<id>.<secret>`: 16 random bytes and 32 random bytes, base64url. */
const TOKEN_PATTERN = /^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/;

export type InvitationStatus = "pending" | "used" | "expired" | "revoked";

/** An invitation as the superadmin sees it; the token and its hash never leave this module. */
export interface InvitationRecord {
  readonly id: string;
  readonly label: string | null;
  /** The Bots the account gets, and the one that opens first for it. */
  readonly bots: InvitedBot[];
  readonly primaryBot: string | null;
  readonly status: InvitationStatus;
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly usedAt: Date | null;
  readonly usedBy: { readonly name: string; readonly email: string } | null;
  readonly revokedAt: Date | null;
}

/** What a token holder may learn: the invitation can be used until `expiresAt`, or why it cannot. */
export type InvitationCheck =
  | { readonly ok: true; readonly id: string; readonly expiresAt: Date }
  | { readonly ok: false; readonly code: Extract<AccessErrorCode, `INVITATION_${string}`> };

const hashSecret = (secret: string): Buffer => createHash("sha256").update(secret).digest();

const codeFor = {
  used: "INVITATION_USED",
  revoked: "INVITATION_REVOKED",
  expired: "INVITATION_EXPIRED",
} as const;

function statusOf(
  row: { usedAt: Date | null; revokedAt: Date | null; expiresAt: Date },
  now: Date,
): InvitationStatus {
  if (row.usedAt) return "used";
  if (row.revokedAt) return "revoked";
  return row.expiresAt.getTime() > now.getTime() ? "pending" : "expired";
}

/**
 * Creates a pending invitation. The returned token is the only copy of the secret. A Bot that is
 * not an active one of this company, or a right its maker does not have on it, is refused with
 * `AccessTargetNotFound`.
 */
export async function createInvitation(
  database: Database,
  input: {
    createdBy: string;
    label?: string | null;
    bots?: InvitedBot[];
    primaryBot?: string | null;
    now?: Date;
  },
): Promise<{ invitation: InvitationRecord; token: string }> {
  const now = input.now ?? new Date();
  const id = randomBytes(16).toString("base64url");
  const secret = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + INVITATION_LIFETIME_MS);
  const label = input.label?.trim() || null;
  const { bots = [], primaryBot = null } = input;
  if (bots.length > 0) {
    const own = await readRights(database, input.createdBy);
    const gives = ({ botId, rights }: InvitedBot) => {
      const mine = own.get(botId);
      return mine !== undefined && sameRights(commonRights(rights, mine), rights);
    };
    if (!bots.every(gives)) throw new AccessTargetNotFound();
  }
  await database.insert(invitation).values({
    id,
    secretHash: hashSecret(secret).toString("hex"),
    label,
    bots,
    primaryBot,
    createdBy: input.createdBy,
    createdAt: now,
    expiresAt,
  });
  return {
    invitation: {
      id,
      label,
      bots,
      primaryBot,
      status: "pending",
      createdAt: now,
      expiresAt,
      usedAt: null,
      usedBy: null,
      revokedAt: null,
    },
    token: `${id}.${secret}`,
  };
}

/**
 * The newest invitations first, with the account each used one created: all of them, or those
 * `createdBy` made. One whose maker may invite nobody any more lets nobody in, so it reads as
 * revoked.
 */
export async function listInvitations(
  database: Database,
  input: { limit: number; createdBy?: string | undefined; now?: Date },
): Promise<InvitationRecord[]> {
  const now = input.now ?? new Date();
  const rows = await database.query.invitation.findMany({
    columns: {
      id: true,
      label: true,
      bots: true,
      primaryBot: true,
      createdBy: true,
      createdAt: true,
      expiresAt: true,
      usedAt: true,
      revokedAt: true,
    },
    ...(input.createdBy === undefined ? {} : { where: { createdBy: input.createdBy } }),
    with: { invitee: { columns: { name: true, email: true } } },
    orderBy: { createdAt: "desc" },
    limit: input.limit,
  });
  const inviting = new Set((await inviters(database)).map(({ id }) => id));
  const standing = (row: (typeof rows)[number]): InvitationStatus => {
    const status = statusOf(row, now);
    return status === "pending" && !inviting.has(row.createdBy) ? "revoked" : status;
  };
  return rows.map((row) => ({
    id: row.id,
    label: row.label,
    bots: row.bots,
    primaryBot: row.primaryBot,
    status: standing(row),
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    usedAt: row.usedAt,
    usedBy: row.invitee ? { name: row.invitee.name, email: row.invitee.email } : null,
    revokedAt: row.revokedAt,
  }));
}

/** The invitation whose secret the token carries, in any state; the hash is compared in constant time. */
async function invitationOf(database: Database, token: string) {
  const parts = TOKEN_PATTERN.exec(token);
  if (!parts) return null;
  const [, id = "", secret = ""] = parts;
  const row = await database.query.invitation.findFirst({
    columns: {
      id: true,
      secretHash: true,
      createdBy: true,
      expiresAt: true,
      usedAt: true,
      revokedAt: true,
    },
    where: { id },
  });
  const stored = row ? Buffer.from(row.secretHash, "hex") : null;
  const presented = hashSecret(secret);
  return row && stored?.length === presented.length && timingSafeEqual(stored, presented)
    ? row
    : null;
}

/** Who may invite people, asked again when a link is used, not only when it was made. */
const inviters = (database: Database) =>
  database
    .select({ id: user.id })
    .from(user)
    .leftJoin(personPermission, eq(personPermission.userId, user.id))
    .where(and(openAccount, or(eq(user.superadmin, true), eq(personPermission.invite, true))));

async function makerInvites(database: Database, { createdBy }: { createdBy: string }) {
  return (await inviters(database)).some(({ id }) => id === createdBy);
}

/**
 * Verifies a token without using it. The reason an invitation cannot be used is told only to
 * someone holding its secret.
 */
export async function checkInvitation(
  database: Database,
  token: string,
  now: Date = new Date(),
): Promise<InvitationCheck> {
  const row = await invitationOf(database, token);
  if (!row) return { ok: false, code: "INVITATION_INVALID" };
  const status = statusOf(row, now);
  if (status !== "pending") return { ok: false, code: codeFor[status] };
  if (!(await makerInvites(database, row))) return { ok: false, code: codeFor.revoked };
  return { ok: true, id: row.id, expiresAt: row.expiresAt };
}

/** The id of the invitation this token opens, used or not; `null` when it carries no secret of one. */
export async function invitationIdOf(database: Database, token: string): Promise<string | null> {
  return (await invitationOf(database, token))?.id ?? null;
}

/**
 * Uses a pending invitation whose token `checkInvitation` accepted. One conditional UPDATE marks
 * it, so of two sign-ups holding the same link only one gets the row back; the other learns why.
 */
export async function claimInvitation(
  database: Database,
  id: string,
  now: Date = new Date(),
): Promise<{ readonly ok: true } | { readonly ok: false; readonly code: AccessErrorCode }> {
  const claimed = await database
    .update(invitation)
    .set({ usedAt: now })
    .where(
      and(
        eq(invitation.id, id),
        isNull(invitation.usedAt),
        isNull(invitation.revokedAt),
        gt(invitation.expiresAt, now),
        inArray(invitation.createdBy, inviters(database)),
      ),
    )
    .returning({ id: invitation.id });
  if (claimed.length === 1) return { ok: true };
  const row = await database.query.invitation.findFirst({
    columns: { createdBy: true, expiresAt: true, usedAt: true, revokedAt: true },
    where: { id },
  });
  if (!row) return { ok: false, code: "INVITATION_INVALID" };
  const status = statusOf(row, now);
  if (status !== "pending") return { ok: false, code: codeFor[status] };
  return { ok: false, code: (await makerInvites(database, row)) ? codeFor.used : codeFor.revoked };
}

/**
 * Records the account a claimed invitation created, once that account exists, and gives it the Bots
 * the invitation holds. A second call for the same invitation changes nothing.
 */
export async function recordInvitee(database: Database, id: string, userId: string): Promise<void> {
  await grantInvited(database, userId, async (tx) => {
    const [row] = await tx
      .update(invitation)
      .set({ usedBy: userId, introduction: "open" })
      .where(and(eq(invitation.id, id), isNull(invitation.usedBy), isNotNull(invitation.usedAt)))
      .returning({
        invitedBy: invitation.createdBy,
        bots: invitation.bots,
        primaryBot: invitation.primaryBot,
      });
    return row ?? null;
  });
}

/**
 * Revokes a pending invitation; an unknown id is `not-found`, any other state `not-pending`. With
 * `createdBy`, somebody else's invitation is unknown.
 */
export async function revokeInvitation(
  database: Database,
  id: string,
  { createdBy, now = new Date() }: { createdBy?: string | undefined; now?: Date } = {},
): Promise<
  | { readonly ok: true; readonly invitation: InvitationRecord }
  | { readonly ok: false; readonly reason: "not-found" | "not-pending" }
> {
  const revoked = await database
    .update(invitation)
    .set({ revokedAt: now })
    .where(
      and(
        eq(invitation.id, id),
        createdBy === undefined ? undefined : eq(invitation.createdBy, createdBy),
        isNull(invitation.usedAt),
        isNull(invitation.revokedAt),
        gt(invitation.expiresAt, now),
      ),
    )
    .returning({
      id: invitation.id,
      label: invitation.label,
      bots: invitation.bots,
      primaryBot: invitation.primaryBot,
      createdAt: invitation.createdAt,
      expiresAt: invitation.expiresAt,
    });
  const row = revoked[0];
  if (row)
    return {
      ok: true,
      invitation: { ...row, status: "revoked", usedAt: null, usedBy: null, revokedAt: now },
    };
  const exists = await database.query.invitation.findFirst({
    columns: { id: true },
    where: createdBy === undefined ? { id } : { id, createdBy },
  });
  return { ok: false, reason: exists ? "not-pending" : "not-found" };
}
