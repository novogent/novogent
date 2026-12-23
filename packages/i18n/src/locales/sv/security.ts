import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Inloggning och säkerhet",
  loadFailed: "Det gick inte att ladda. Försök igen.",
  confirm: {
    title: "Bekräfta att det är du",
    body: "Logga in igen innan du fortsätter, för säkerhets skull.",
    passkey: "Bekräfta med lösennyckel",
    password: "Lösenord",
    submit: "Bekräfta med lösenord",
    working: "Kontrollerar…",
  },
  passkeys: {
    title: "Lösennycklar",
    footer:
      "Med en lösennyckel loggar du in med fingeravtryck, ansikte eller enhetens PIN-kod. Den fungerar på arbetsytans huvudadress.",
    unnamed: "Lösennyckel",
    added: "Tillagd {{date}}",
    empty: "Inga lösennycklar än",
    add: "Lägg till lösennyckel",
    adding: "Väntar på din lösennyckel…",
    remove: "Ta bort",
    lastWayIn:
      "Lägg till ett lösenord eller ännu en lösennyckel innan du tar bort den enda du har.",
    notHere: "Lösennycklar fungerar inte i det här fönstret eller på den här adressen.",
  },
  password: {
    title: "Lösenord",
    footer: "Använd lösenordet där lösennycklar inte fungerar, till exempel i datorappen.",
    isSet: "Finns",
    none: "Saknas",
    setUp: "Skapa ett reservlösenord",
    change: "Byt lösenord",
    current: "Nuvarande lösenord",
    new: "Nytt lösenord",
    save: "Spara lösenord",
    saving: "Sparar…",
    saved: "Lösenordet har sparats.",
    changed: "Lösenordet har bytts. Dina andra enheter har loggats ut.",
    cancel: "Avbryt",
  },
  devices: {
    title: "Enheter",
    footer:
      "När du loggar ut en enhet avslutas inloggningen där. Det går att logga in på den igen.",
    thisDevice: "Den här enheten",
    lastActive: "Senast aktiv: {{time}}",
    desktop: "Novogents datorapp",
    unknown: "Okänd enhet",
    signOut: "Logga ut",
    signOutOthers: "Logga ut alla andra enheter",
  },
};
