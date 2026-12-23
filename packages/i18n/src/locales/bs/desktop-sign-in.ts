import type { Translated } from "../../translation";

export const desktopSignIn: Translated = {
  withBrowser: "Prijavi se u pregledniku",
  withBrowserHint: "U pregledniku možete koristiti svoj pristupni ključ.",
  starting: "Otvaranje preglednika…",
  waitingTitle: "Nastavite u pregledniku",
  waitingBody: "Tamo se prijavite i odobrite ovaj kod. Ovaj prozor će se sam prijaviti.",
  code: "Kod",
  openAgain: "Ponovo otvori preglednik",
  cancel: "Otkaži",
  denied: "Prijava je odbijena u pregledniku.",
  expired: "Kod je istekao prije nego što je odobren.",
  failed: "Prijava nije pokrenuta. Provjerite vezu pa pokušajte ponovo.",
  tryAgain: "Pokušaj ponovo",
  approval: {
    title: "Prijava u aplikaciju za računar",
    signInFirst:
      "Prvo se prijavite ovdje. Zatim odobrite kod koji prikazuje aplikacija za računar.",
    body: "Aplikacija Novogent za računar traži prijavu na račun {{name}}. Odobrite samo ako vaša aplikacija upravo sada prikazuje isti ovaj kod.",
    approve: "Odobri",
    deny: "Odbij",
    working: "Čuvanje…",
    approved: "Aplikacija za računar je prijavljena. Možete zatvoriti ovu stranicu.",
    denied: "Odbijeno. Aplikacija za računar ostaje odjavljena.",
    invalid: "Ovaj kod ne radi. Počnite ispočetka u aplikaciji za računar.",
    expired: "Ovaj kod je istekao. Počnite ispočetka u aplikaciji za računar.",
    used: "Ovaj kod je već iskorišten. Ako treba, počnite ispočetka u aplikaciji za računar.",
    enterCode: "Kod iz aplikacije za računar",
    continue: "Nastavi",
    loadFailed: "Kod nije provjeren. Pokušajte ponovo.",
  },
};
