import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Inloggen en beveiliging",
  loadFailed: "Laden is niet gelukt. Probeer het opnieuw.",
  confirm: {
    title: "Bevestig dat jij het bent",
    body: "Log voor de veiligheid opnieuw in voordat je doorgaat.",
    passkey: "Bevestigen met een toegangssleutel",
    password: "Wachtwoord",
    submit: "Bevestigen met wachtwoord",
    working: "Controleren…",
  },
  passkeys: {
    title: "Toegangssleutels",
    footer:
      "Met een toegangssleutel log je in met je vingerafdruk, je gezicht of de pincode van je apparaat. Dit werkt op het hoofdadres van deze werkruimte.",
    unnamed: "Toegangssleutel",
    added: "Toegevoegd: {{date}}",
    empty: "Nog geen toegangssleutels",
    add: "Toegangssleutel toevoegen",
    adding: "Wachten op je toegangssleutel…",
    remove: "Verwijderen",
    lastWayIn:
      "Voeg eerst een wachtwoord of een andere toegangssleutel toe voordat je je enige toegangssleutel verwijdert.",
    notHere: "Toegangssleutels werken niet in dit venster of op dit adres.",
  },
  password: {
    title: "Wachtwoord",
    footer: "Gebruik je wachtwoord waar toegangssleutels niet werken, zoals in de desktopapp.",
    isSet: "Ingesteld",
    none: "Geen",
    setUp: "Reservewachtwoord instellen",
    change: "Wachtwoord wijzigen",
    current: "Huidig wachtwoord",
    new: "Nieuw wachtwoord",
    save: "Wachtwoord opslaan",
    saving: "Opslaan…",
    saved: "Wachtwoord opgeslagen",
    changed: "Wachtwoord gewijzigd. Je andere apparaten zijn uitgelogd.",
    cancel: "Annuleren",
  },
  devices: {
    title: "Apparaten",
    footer: "Log je een apparaat uit, dan moet je daar opnieuw inloggen om verder te gaan.",
    thisDevice: "Dit apparaat",
    lastActive: "Laatst actief: {{time}}",
    desktop: "Desktopapp van Novogent",
    unknown: "Onbekend apparaat",
    signOut: "Uitloggen",
    signOutOthers: "Alle andere apparaten uitloggen",
  },
};
