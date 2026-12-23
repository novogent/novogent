import type { Translated } from "../../translation";

export const security: Translated = {
  title: "Bejelentkezés és biztonság",
  loadFailed: "Ezt nem sikerült betölteni. Próbáld újra.",
  confirm: {
    title: "Igazold, hogy te vagy az",
    body: "A biztonságod érdekében jelentkezz be újra, mielőtt folytatod.",
    passkey: "Igazolás azonosítókulccsal",
    password: "Jelszó",
    submit: "Igazolás jelszóval",
    working: "Ellenőrzés…",
  },
  passkeys: {
    title: "Azonosítókulcsok",
    footer:
      "Azonosítókulccsal az ujjlenyomatoddal, az arcoddal vagy a készülék PIN-kódjával jelentkezel be. A munkaterület fő címén működik.",
    unnamed: "Azonosítókulcs",
    added: "Hozzáadva: {{date}}",
    empty: "Még nincs azonosítókulcs",
    add: "Azonosítókulcs hozzáadása",
    adding: "Várakozás az azonosítókulcsra…",
    remove: "Eltávolítás",
    lastWayIn:
      "Adj hozzá jelszót vagy egy másik azonosítókulcsot, mielőtt eltávolítod az egyetlent.",
    notHere: "Az azonosítókulcsok ebben az ablakban vagy ezen a címen nem működnek.",
  },
  password: {
    title: "Jelszó",
    footer:
      "A jelszavadat ott használd, ahol az azonosítókulcs nem működik, például az asztali alkalmazásban.",
    isSet: "Beállítva",
    none: "Nincs",
    setUp: "Tartalék jelszó beállítása",
    change: "Jelszó módosítása",
    current: "Jelenlegi jelszó",
    new: "Új jelszó",
    save: "Jelszó mentése",
    saving: "Mentés…",
    saved: "Jelszó mentve.",
    changed: "Jelszó módosítva. A többi készüléked kijelentkeztetve.",
    cancel: "Mégse",
  },
  devices: {
    title: "Készülékek",
    footer:
      "Ha kijelentkeztetsz egy készüléket, ott véget ér a bejelentkezés. Később újra be lehet jelentkezni rajta.",
    thisDevice: "Ez a készülék",
    lastActive: "Utoljára aktív: {{time}}",
    desktop: "Novogent asztali alkalmazás",
    unknown: "Ismeretlen készülék",
    signOut: "Kijelentkeztetés",
    signOutOthers: "Minden más készülék kijelentkeztetése",
  },
};
