import type { AccessErrorCode } from "@novogent/api/schemas/access";

/** Every code the sign-up rules refuse with; typed against the server's list so none is missed. */
const ACCESS_KEYS = {
  SIGN_UP_CLOSED: "errors.signUpClosed",
  INVITATION_INVALID: "errors.invitationInvalid",
  INVITATION_EXPIRED: "errors.invitationExpired",
  INVITATION_USED: "errors.invitationUsed",
  INVITATION_REVOKED: "errors.invitationRevoked",
  OWNER_CODE_INVALID: "errors.ownerCodeInvalid",
  ACCOUNT_CLOSED: "errors.accountClosed",
} as const satisfies Record<AccessErrorCode, string>;

/** better-auth's own codes the sign-in and sign-up forms meet, and the API's other refusals. */
const OTHER_KEYS = {
  INVALID_EMAIL_OR_PASSWORD: "errors.wrongCredentials",
  USER_ALREADY_EXISTS: "errors.emailTaken",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "errors.emailTaken",
  PASSWORD_TOO_SHORT: "errors.passwordTooShort",
  PASSWORD_TOO_LONG: "errors.passwordTooLong",
  INVALID_PASSWORD: "errors.wrongPassword",
  PASSWORD_ALREADY_SET: "errors.passwordAlreadySet",
  LAST_WAY_IN: "security.passkeys.lastWayIn",
  FORBIDDEN: "errors.forbidden",
  INVITATION_NOT_PENDING: "errors.invitationNotPending",
  AUTH_CANCELLED: "errors.passkeyCancelled",
  REGISTRATION_CANCELLED: "errors.passkeyCancelled",
  ERROR_CEREMONY_ABORTED: "errors.passkeyCancelled",
  ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY: "errors.passkeyCancelled",
  SIGN_UP_TICKET_INVALID: "errors.signUpExpired",
  SESSION_NOT_FRESH: "errors.sessionNotFresh",
  INVALID_CODE: "errors.wrongCode",
  INVALID_BACKUP_CODE: "errors.wrongBackupCode",
  INVALID_TWO_FACTOR_COOKIE: "errors.codeExpired",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: "errors.codeTries",
  ACCOUNT_TEMPORARILY_LOCKED: "errors.codeLocked",
  TOO_MANY_REQUESTS: "errors.tooMany",
  PASSKEY_NOT_FOUND: "errors.passkeyNotRecognized",
  AUTHENTICATION_FAILED: "errors.passkeyNotRecognized",
  ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED: "errors.passkeyExists",
  ERROR_INVALID_DOMAIN: "errors.passkeyWrongAddress",
  ERROR_INVALID_RP_ID: "errors.passkeyWrongAddress",
  ERROR_AUTHENTICATOR_MISSING_DISCOVERABLE_CREDENTIAL_SUPPORT: "errors.passkeyUnsupported",
  ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT: "errors.passkeyUnsupported",
} as const;

const KEYS = { ...ACCESS_KEYS, ...OTHER_KEYS };

const isKnown = (code: string): code is keyof typeof KEYS => Object.hasOwn(KEYS, code);

/**
 * The catalog key for a server's field-free error code. The server's message is never shown:
 * it is English and not written for the person in front of the screen.
 */
export function errorKey(code: unknown): (typeof KEYS)[keyof typeof KEYS] | "errors.unknown" {
  return typeof code === "string" && isKnown(code) ? KEYS[code] : "errors.unknown";
}

/** The field-free code on an error, whose shapes do not all carry one. */
export function errorCodeOf(error: unknown): string | undefined {
  if (typeof error !== "object" || !error) return undefined;
  const code: unknown = Reflect.get(error, "code");
  if (typeof code === "string") return code;
  // better-auth's own limit answers with a status alone.
  return Reflect.get(error, "status") === 429 ? "TOO_MANY_REQUESTS" : undefined;
}
