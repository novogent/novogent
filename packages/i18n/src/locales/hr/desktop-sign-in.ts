import type { Translated } from "../../translation";

export const desktopSignIn: Translated = {
  withBrowser: "Prijavi se u pregledniku",
  withBrowserHint: "U pregledniku se možete prijaviti pristupnim ključem.",
  starting: "Otvaranje preglednika…",
  waitingTitle: "Nastavite u pregledniku",
  waitingBody:
    "Prijavite se ondje i odobrite ovaj kod. U ovom ćete prozoru biti prijavljeni automatski.",
  code: "Kod",
  openAgain: "Ponovno otvori preglednik",
  cancel: "Odustani",
  denied: "Prijava je odbijena u pregledniku.",
  expired: "Kod je istekao prije nego što je odobren.",
  failed: "Prijava se nije pokrenula. Provjerite vezu pa pokušajte ponovno.",
  tryAgain: "Pokušaj ponovno",
  approval: {
    title: "Prijava u aplikaciju za računalo",
    signInFirst:
      "Prvo se prijavite ovdje. Zatim odobrite kod koji prikazuje aplikacija za računalo.",
    body: "Novogentova aplikacija za računalo traži prijavu za račun: {{name}}. Odobrite samo ako vaša aplikacija upravo sada prikazuje isti ovaj kod.",
    approve: "Odobri",
    deny: "Odbij",
    working: "Spremanje…",
    approved: "Prijavljeni ste u aplikaciju za računalo. Ovu stranicu možete zatvoriti.",
    denied: "Odbijeno. U aplikaciji za računalo ostajete odjavljeni.",
    invalid: "Ovaj kod ne vrijedi. Počnite ispočetka u aplikaciji za računalo.",
    expired: "Ovaj je kod istekao. Počnite ispočetka u aplikaciji za računalo.",
    used: "Ovaj je kod već iskorišten. Ako treba, počnite ispočetka u aplikaciji za računalo.",
    enterCode: "Kod iz aplikacije za računalo",
    continue: "Nastavi",
    loadFailed: "Kod nije provjeren. Pokušajte ponovno.",
  },
};
