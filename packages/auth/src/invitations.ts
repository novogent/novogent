import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import type { Database } from "@novogent/db";
import { invitation } from "@novogent/db/schema/invitations";
import { and, eq, gt, isNull } from "drizzle-orm";

import type { AccessErrorCode } from "./codes";

/**
 * How long an invitation link works. better-auth's organization invitations default to 48 hours
 * too; a member reaches every Bot, so a leaked link should stop working soon, and the superadmin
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

/** Creates a pending invitation. The returned token is the only copy of the secret. */
export async function createInvitation(
  database: Database,
  input: { createdBy: string; label?: string | null; now?: Date },
): Promise<{ invitation: InvitationRecord; token: string }> {
  const now = input.now ?? new Date();
  const id = randomBytes(16).toString("base64url");
  const secret = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + INVITATION_LIFETIME_MS);
  const label = input.label?.trim() || null;
  await database.insert(invitation).values({
    id,
    secretHash: hashSecret(secret).toString("hex"),
    label,
    createdBy: input.createdBy,
    createdAt: now,
    expiresAt,
  });
  return {
    invitation: {
      id,
      label,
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

/** The newest invitations first, with the account each used one created. */
export async function listInvitations(
  database: Database,
  input: { limit: number; now?: Date },
): Promise<InvitationRecord[]> {
  const now = input.now ?? new Date();
  const rows = await database.query.invitation.findMany({
    columns: {
      id: true,
      label: true,
      createdAt: true,
      expiresAt: true,
      usedAt: true,
      revokedAt: true,
    },
    with: { invitee: { columns: { name: true, email: true } } },
    orderBy: { createdAt: "desc" },
    limit: input.limit,
  });
  return rows.map((row) => ({
    id: row.id,
    label: row.label,
    status: statusOf(row, now),
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    usedAt: row.usedAt,
    usedBy: row.invitee ? { name: row.invitee.name, email: row.invitee.email } : null,
    revokedAt: row.revokedAt,
  }));
}

/**
 * Verifies a token without using it. The secret's hash is compared in constant time, and the
 * reason an invitation cannot be used is told only to someone holding its secret.
 */
export async function checkInvitation(
  database: Database,
  token: string,
  now: Date = new Date(),
): Promise<InvitationCheck> {
  const parts = TOKEN_PATTERN.exec(token);
  if (!parts) return { ok: false, code: "INVITATION_INVALID" };
  const [, id = "", secret = ""] = parts;
  const row = await database.query.invitation.findFirst({
    columns: { id: true, secretHash: true, expiresAt: true, usedAt: true, revokedAt: true },
    where: { id },
  });
  const stored = row ? Buffer.from(row.secretHash, "hex") : null;
  const presented = hashSecret(secret);
  if (!row || stored?.length !== presented.length || !timingSafeEqual(stored, presented))
    return { ok: false, code: "INVITATION_INVALID" };
  const status = statusOf(row, now);
  if (status !== "pending") return { ok: false, code: codeFor[status] };
  return { ok: true, id: row.id, expiresAt: row.expiresAt };
}

/** The id part of an invitation token, or `null` when the value cannot be a token. */
export function invitationIdOf(token: string): string | null {
  return TOKEN_PATTERN.exec(token)?.[1] ?? null;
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
      ),
    )
    .returning({ id: invitation.id });
  if (claimed.length === 1) return { ok: true };
  const row = await database.query.invitation.findFirst({
    columns: { expiresAt: true, usedAt: true, revokedAt: true },
    where: { id },
  });
  if (!row) return { ok: false, code: "INVITATION_INVALID" };
  const status = statusOf(row, now);
  return { ok: false, code: status === "pending" ? "INVITATION_USED" : codeFor[status] };
}

/** Records the account a claimed invitation created, once that account exists. */
export async function recordInvitee(database: Database, id: string, userId: string): Promise<void> {
  await database
    .update(invitation)
    .set({ usedBy: userId })
    .where(and(eq(invitation.id, id), isNull(invitation.usedBy)));
}

/** Revokes a pending invitation; an unknown id is `not-found`, any other state `not-pending`. */
export async function revokeInvitation(
  database: Database,
  id: string,
  now: Date = new Date(),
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
        isNull(invitation.usedAt),
        isNull(invitation.revokedAt),
        gt(invitation.expiresAt, now),
      ),
    )
    .returning({
      id: invitation.id,
      label: invitation.label,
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
    where: { id },
  });
  return { ok: false, reason: exists ? "not-pending" : "not-found" };
}
