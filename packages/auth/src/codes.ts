/**
 * The field-free codes the sign-up rules and the invitation procedures refuse with. Clients
 * translate them; the messages beside them are never shown. This module imports nothing, so a
 * client-safe schema may re-export it.
 */
export const ACCESS_ERROR_CODES = [
  "SIGN_UP_CLOSED",
  "INVITATION_INVALID",
  "INVITATION_EXPIRED",
  "INVITATION_USED",
  "INVITATION_REVOKED",
  "OWNER_CODE_INVALID",
  "ACCOUNT_CLOSED",
] as const;

export type AccessErrorCode = (typeof ACCESS_ERROR_CODES)[number];

/** The client ids the desktop and the phone app ask for a sign-in code with; no other is accepted. */
export const DESKTOP_CLIENT_ID = "novogent-desktop";
export const PHONE_CLIENT_ID = "novogent-phone";

/** What a server signs with a sign-in's token to prove to a phone that `origin` is its own. */
export const addressProofText = (origin: string, nonce: string): string =>
  `novogent-address\n${origin}\n${nonce}`;

/** What a server signs with a sign-in's end key to prove to a phone that the sign-in is over. */
export const endProofText = (origin: string, nonce: string): string =>
  `novogent-ended\n${origin}\n${nonce}`;
