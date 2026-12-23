import type { Translated } from "../../translation";

export const desktopSignIn: Translated = {
  withBrowser: "Kirjaudu selaimella",
  withBrowserHint: "Selaimessa voit käyttää pääsyavaintasi.",
  starting: "Avataan selainta…",
  waitingTitle: "Jatka selaimessa",
  waitingBody:
    "Kirjaudu siellä sisään ja hyväksy tämä koodi. Tämä ikkuna kirjautuu sisään itsestään.",
  code: "Koodi",
  openAgain: "Avaa selain uudelleen",
  cancel: "Peruuta",
  denied: "Kirjautuminen hylättiin selaimessa.",
  expired: "Koodi vanhentui, ennen kuin se hyväksyttiin.",
  failed: "Kirjautumista ei voitu aloittaa. Tarkista yhteys ja yritä uudelleen.",
  tryAgain: "Yritä uudelleen",
  approval: {
    title: "Kirjaudu työpöytäsovellukseen",
    signInFirst:
      "Kirjaudu ensin sisään täällä. Hyväksy sitten koodi, jonka työpöytäsovellus näyttää.",
    body: "Novogentin työpöytäsovellus haluaa kirjautua sisään nimellä {{name}}. Hyväksy vain, jos työpöytäsovelluksesi näyttää juuri nyt tämän saman koodin.",
    approve: "Hyväksy",
    deny: "Hylkää",
    working: "Tallennetaan…",
    approved: "Työpöytäsovellus on kirjautunut sisään. Voit sulkea tämän sivun.",
    denied: "Hylätty. Työpöytäsovellusta ei kirjattu sisään.",
    invalid: "Koodi ei toimi. Aloita alusta työpöytäsovelluksessa.",
    expired: "Koodi on vanhentunut. Aloita alusta työpöytäsovelluksessa.",
    used: "Koodi on jo käytetty. Aloita tarvittaessa alusta työpöytäsovelluksessa.",
    enterCode: "Työpöytäsovelluksen koodi",
    continue: "Jatka",
    loadFailed: "Koodia ei voitu tarkistaa. Yritä uudelleen.",
  },
};
