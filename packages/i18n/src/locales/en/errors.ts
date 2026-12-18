export const errors = {
  signUpClosed: "New accounts need an invitation. Ask the person who set up Novogent for a link.",
  invitationInvalid:
    "This invitation link doesn’t work. Check that you copied all of it, or ask for a new one.",
  invitationExpired: "This invitation has expired. Ask for a new link.",
  invitationUsed: "This invitation has already been used. Ask for a new link.",
  invitationRevoked: "This invitation was cancelled. Ask for a new link.",
  ownerCodeInvalid: "This setup code doesn’t match. Use the one from the end of the installation.",
  invitationNotPending: "This invitation can’t be cancelled anymore.",
  wrongCredentials: "That email and password don’t match.",
  emailTaken: "An account with this email already exists. Sign in instead.",
  passwordTooShort: "This password is too short.",
  passwordTooLong: "This password is too long.",
  wrongPassword: "That password isn’t right.",
  passwordAlreadySet: "This account already has a password. Reload the page to change it.",
  passkeyCancelled: "The passkey prompt was closed. Try again when you’re ready.",
  passkeyWrongAddress:
    "Passkeys for this company work at its main address. Open Novogent there, or use your password.",
  passkeyExists: "This device already has a passkey for this account.",
  passkeyNotRecognized:
    "This passkey isn’t registered here anymore. Sign in with your password, then add a new one.",
  passkeyUnsupported: "This device can’t save a passkey. Use a password instead.",
  signUpExpired: "This sign-up took too long and has expired. Start again.",
  sessionNotFresh: "For your security, sign in again before you add a passkey.",
  forbidden: "Only the person who set up Novogent can do this.",
  unknown: "Something went wrong. Try again.",
} as const;
