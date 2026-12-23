import type { Translated } from "../../translation";

export const desktopSignIn: Translated = {
  withBrowser: "Bejelentkezés a böngészőben",
  withBrowserHint: "A böngészőben az azonosítókulcsodat is használhatod.",
  starting: "Böngésző megnyitása…",
  waitingTitle: "Folytasd a böngészőben",
  waitingBody:
    "Jelentkezz be ott, és hagyd jóvá ezt a kódot. Ezután ebben az ablakban is be leszel jelentkezve.",
  code: "Kód",
  openAgain: "Böngésző megnyitása újra",
  cancel: "Mégse",
  denied: "A bejelentkezést elutasították a böngészőben.",
  expired: "A kód lejárt, mielőtt jóváhagytad volna.",
  failed: "A bejelentkezés nem indult el. Ellenőrizd a kapcsolatot, és próbáld újra.",
  tryAgain: "Újra",
  approval: {
    title: "Bejelentkezés az asztali alkalmazásba",
    signInFirst:
      "Előbb itt jelentkezz be. Utána hagyd jóvá az asztali alkalmazásban látható kódot.",
    body: "A Novogent asztali alkalmazása be szeretne jelentkezni ezzel a fiókkal: {{name}}. Csak akkor hagyd jóvá, ha az asztali alkalmazásod most pontosan ezt a kódot mutatja.",
    approve: "Jóváhagyás",
    deny: "Elutasítás",
    working: "Mentés…",
    approved: "Bejelentkeztél az asztali alkalmazásba. Ezt az oldalt bezárhatod.",
    denied: "Elutasítva. Az asztali alkalmazás nem jelentkezett be.",
    invalid: "Ez a kód nem működik. Kezdd újra az asztali alkalmazásban.",
    expired: "Ez a kód lejárt. Kezdd újra az asztali alkalmazásban.",
    used: "Ezt a kódot már felhasználták. Ha kell, kezdd újra az asztali alkalmazásban.",
    enterCode: "Az asztali alkalmazásban látható kód",
    continue: "Folytatás",
    loadFailed: "Nem sikerült ellenőrizni a kódot. Próbáld újra.",
  },
};
