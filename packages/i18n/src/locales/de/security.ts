import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Anmeldung und Sicherheit",
  loadFailed: "Das konnte nicht geladen werden. Versuch es noch einmal.",
  confirm: {
    title: "Bestätige, dass du es bist",
    body: "Melde dich zu deiner Sicherheit noch einmal an, bevor es weitergeht.",
    passkey: "Mit Passkey bestätigen",
    password: "Passwort",
    submit: "Mit Passwort bestätigen",
    working: "Wird geprüft…",
  },
  passkeys: {
    title: "Passkeys",
    footer:
      "Mit einem Passkey meldest du dich per Fingerabdruck, Gesicht oder Geräte-PIN an. Er funktioniert unter der Hauptadresse dieses Workspace.",
    unnamed: "Passkey",
    added: "Hinzugefügt: {{date}}",
    empty: "Noch keine Passkeys",
    add: "Passkey hinzufügen",
    adding: "Warten auf deinen Passkey…",
    remove: "Entfernen",
    lastWayIn:
      "Füge ein Passwort oder einen weiteren Passkey hinzu, bevor du deinen einzigen Passkey entfernst.",
    notHere: "In diesem Fenster oder unter dieser Adresse funktionieren keine Passkeys.",
  },
  password: {
    title: "Passwort",
    footer:
      "Dein Passwort brauchst du dort, wo Passkeys nicht funktionieren, etwa in der Desktop-App.",
    isSet: "Festgelegt",
    none: "Keins",
    setUp: "Passwort als Ersatz festlegen",
    change: "Passwort ändern",
    current: "Aktuelles Passwort",
    new: "Neues Passwort",
    save: "Passwort speichern",
    saving: "Wird gespeichert…",
    saved: "Passwort gespeichert.",
    changed: "Passwort geändert. Deine anderen Geräte sind abgemeldet.",
    cancel: "Abbrechen",
  },
  devices: {
    title: "Geräte",
    footer:
      "Wenn du ein Gerät abmeldest, endet die Anmeldung dort. Du kannst dich auf dem Gerät wieder anmelden.",
    thisDevice: "Dieses Gerät",
    lastActive: "Zuletzt aktiv: {{time}}",
    desktop: "Novogent-Desktop-App",
    unknown: "Unbekanntes Gerät",
    signOut: "Abmelden",
    signOutOthers: "Alle anderen Geräte abmelden",
  },
};
