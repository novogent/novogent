import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Přihlášení a zabezpečení",
  loadFailed: "Načtení se nepodařilo. Zkuste to znovu.",
  confirm: {
    title: "Potvrďte, že jste to vy",
    body: "Než budete pokračovat, z bezpečnostních důvodů se znovu přihlaste.",
    passkey: "Potvrdit přístupovým klíčem",
    password: "Heslo",
    submit: "Potvrdit heslem",
    working: "Ověřování…",
  },
  passkeys: {
    title: "Přístupové klíče",
    footer:
      "S přístupovým klíčem se přihlásíte otiskem prstu, obličejem nebo PINem zařízení. Funguje na hlavní adrese tohoto pracovního prostoru.",
    unnamed: "Přístupový klíč",
    added: "Přidáno: {{date}}",
    empty: "Zatím žádné přístupové klíče",
    add: "Přidat přístupový klíč",
    adding: "Čeká se na přístupový klíč…",
    remove: "Odebrat",
    lastWayIn: "Než svůj jediný přístupový klíč odeberete, přidejte heslo nebo další klíč.",
    notHere: "V tomto okně nebo na této adrese přístupové klíče nefungují.",
  },
  password: {
    title: "Heslo",
    footer: "Heslo použijte tam, kde přístupové klíče nefungují, například v aplikaci pro počítač.",
    isSet: "Nastaveno",
    none: "Žádné",
    setUp: "Nastavit záložní heslo",
    change: "Změnit heslo",
    current: "Současné heslo",
    new: "Nové heslo",
    save: "Uložit heslo",
    saving: "Ukládání…",
    saved: "Heslo uloženo.",
    changed: "Heslo změněno. Vaše ostatní zařízení jsou odhlášená.",
    cancel: "Zrušit",
  },
  devices: {
    title: "Zařízení",
    footer:
      "Když zařízení odhlásíte, přihlášení na něm skončí. Znovu se na něm můžete přihlásit kdykoli.",
    thisDevice: "Toto zařízení",
    lastActive: "Naposledy aktivní: {{time}}",
    desktop: "Aplikace Novogent pro počítač",
    unknown: "Neznámé zařízení",
    signOut: "Odhlásit",
    signOutOthers: "Odhlásit všechna ostatní zařízení",
  },
};
