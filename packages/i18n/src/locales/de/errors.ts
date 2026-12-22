import type { Translated } from "../../translation";

export const errors: Translated = {
  signUpClosed:
    "Für ein neues Konto brauchst du eine Einladung. Frag die Person, die Novogent eingerichtet hat, nach einem Link.",
  invitationInvalid:
    "Dieser Einladungslink funktioniert nicht. Prüfe, ob du ihn vollständig kopiert hast, oder frag nach einem neuen.",
  invitationExpired: "Diese Einladung ist abgelaufen. Frag nach einem neuen Link.",
  invitationUsed: "Diese Einladung wurde schon verwendet. Frag nach einem neuen Link.",
  invitationRevoked: "Diese Einladung wurde zurückgezogen. Frag nach einem neuen Link.",
  ownerCodeInvalid:
    "Dieser Einrichtungscode stimmt nicht. Verwende den, der am Ende der Installation angezeigt wurde.",
  invitationNotPending: "Diese Einladung lässt sich nicht mehr zurückziehen.",
  wrongCredentials: "E-Mail-Adresse und Passwort passen nicht zusammen.",
  emailTaken: "Mit dieser E-Mail-Adresse gibt es schon ein Konto. Melde dich damit an.",
  passwordTooShort: "Dieses Passwort ist zu kurz.",
  passwordTooLong: "Dieses Passwort ist zu lang.",
  wrongPassword: "Das Passwort stimmt nicht.",
  passwordAlreadySet: "Dieses Konto hat schon ein Passwort. Lade die Seite neu, um es zu ändern.",
  passkeyCancelled:
    "Das Passkey-Fenster wurde geschlossen. Versuch es noch einmal, wenn du so weit bist.",
  passkeyWrongAddress:
    "Passkeys funktionieren nur unter der Hauptadresse dieses Workspace. Öffne Novogent dort oder verwende dein Passwort.",
  passkeyExists: "Auf diesem Gerät gibt es schon einen Passkey für dieses Konto.",
  passkeyNotRecognized:
    "Dieser Passkey ist hier nicht mehr registriert. Melde dich mit deinem Passwort an und füge dann einen neuen hinzu.",
  passkeyUnsupported:
    "Dieses Gerät kann keinen Passkey speichern. Verwende stattdessen ein Passwort.",
  signUpExpired:
    "Diese Registrierung hat zu lange gedauert und ist abgelaufen. Fang noch einmal an.",
  sessionNotFresh:
    "Melde dich zu deiner Sicherheit noch einmal an, bevor du einen Passkey hinzufügst.",
  forbidden: "Das kann nur die Person, die Novogent eingerichtet hat.",
  unknown: "Etwas ist schiefgelaufen. Versuch es noch einmal.",
  page: "Diese Seite konnte nicht geöffnet werden.",
  pageUpdated: "Novogent wurde aktualisiert. Die neue Version wird geladen…",
  pageRetry: "Neu laden",
};
