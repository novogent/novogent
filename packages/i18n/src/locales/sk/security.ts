import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Prihlásenie a zabezpečenie",
  loadFailed: "Nepodarilo sa to načítať. Skúste to znova.",
  confirm: {
    title: "Potvrďte, že ste to vy",
    body: "Z bezpečnostných dôvodov sa pred pokračovaním znova prihláste.",
    passkey: "Potvrdiť prístupovým kľúčom",
    password: "Heslo",
    submit: "Potvrdiť heslom",
    working: "Kontroluje sa…",
  },
  passkeys: {
    title: "Prístupové kľúče",
    footer:
      "S prístupovým kľúčom sa prihlásite odtlačkom prsta, tvárou alebo PIN kódom zariadenia. Funguje na hlavnej adrese tohto pracovného priestoru.",
    unnamed: "Prístupový kľúč",
    added: "Pridané: {{date}}",
    empty: "Zatiaľ žiadne prístupové kľúče",
    add: "Pridať prístupový kľúč",
    adding: "Čaká sa na váš prístupový kľúč…",
    remove: "Odstrániť",
    lastWayIn:
      "Skôr než odstránite svoj jediný prístupový kľúč, pridajte si heslo alebo ďalší kľúč.",
    notHere: "V tomto okne alebo na tejto adrese prístupové kľúče nefungujú.",
  },
  password: {
    title: "Heslo",
    footer:
      "Heslo použijete tam, kde prístupové kľúče nefungujú, napríklad v aplikácii pre počítač.",
    isSet: "Nastavené",
    none: "Žiadne",
    setUp: "Nastaviť záložné heslo",
    change: "Zmeniť heslo",
    current: "Súčasné heslo",
    new: "Nové heslo",
    save: "Uložiť heslo",
    saving: "Ukladá sa…",
    saved: "Heslo uložené",
    changed: "Heslo je zmenené. Novogent vás na ostatných zariadeniach odhlásil.",
    cancel: "Zrušiť",
  },
  devices: {
    title: "Zariadenia",
    footer:
      "Keď zariadenie odhlásite, prihlásenie na ňom skončí. Neskôr sa na ňom môžete prihlásiť znova.",
    thisDevice: "Toto zariadenie",
    lastActive: "Naposledy aktívne: {{time}}",
    desktop: "Aplikácia Novogent pre počítač",
    unknown: "Neznáme zariadenie",
    signOut: "Odhlásiť",
    signOutOthers: "Odhlásiť všetky ostatné zariadenia",
  },
};
