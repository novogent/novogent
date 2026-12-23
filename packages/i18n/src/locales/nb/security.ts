import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Innlogging og sikkerhet",
  loadFailed: "Kunne ikke laste inn dette. Prøv igjen.",
  confirm: {
    title: "Bekreft at det er deg",
    body: "Av sikkerhetshensyn må du logge inn på nytt før du fortsetter.",
    passkey: "Bekreft med tilgangsnøkkel",
    password: "Passord",
    submit: "Bekreft med passord",
    working: "Sjekker…",
  },
  passkeys: {
    title: "Tilgangsnøkler",
    footer:
      "Med en tilgangsnøkkel logger du inn med fingeravtrykk, ansikt eller enhetens PIN-kode. Den virker på hovedadressen til arbeidsområdet.",
    unnamed: "Tilgangsnøkkel",
    added: "Lagt til {{date}}",
    empty: "Ingen tilgangsnøkler ennå",
    add: "Legg til tilgangsnøkkel",
    adding: "Venter på tilgangsnøkkelen din…",
    remove: "Fjern",
    lastWayIn:
      "Legg til et passord eller en annen tilgangsnøkkel før du fjerner den eneste du har.",
    notHere: "Tilgangsnøkler virker ikke i dette vinduet eller på denne adressen.",
  },
  password: {
    title: "Passord",
    footer: "Bruk passordet der tilgangsnøkler ikke virker, for eksempel i skrivebordsappen.",
    isSet: "Angitt",
    none: "Ingen",
    setUp: "Lag reservepassord",
    change: "Endre passord",
    current: "Nåværende passord",
    new: "Nytt passord",
    save: "Lagre passordet",
    saving: "Lagrer…",
    saved: "Passordet er lagret.",
    changed: "Passordet er endret. De andre enhetene dine er logget ut.",
    cancel: "Avbryt",
  },
  devices: {
    title: "Enheter",
    footer: "Når du logger ut en enhet, avsluttes innloggingen der. Enheten kan logge inn igjen.",
    thisDevice: "Denne enheten",
    lastActive: "Sist aktiv: {{time}}",
    desktop: "Novogents skrivebordsapp",
    unknown: "Ukjent enhet",
    signOut: "Logg ut",
    signOutOthers: "Logg ut av alle andre enheter",
  },
};
