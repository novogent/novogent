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
] as const;

export type AccessErrorCode = (typeof ACCESS_ERROR_CODES)[number];

/** The client id the desktop app asks for a sign-in code with; the server accepts no other. */
export const DESKTOP_CLIENT_ID = "novogent-desktop";
