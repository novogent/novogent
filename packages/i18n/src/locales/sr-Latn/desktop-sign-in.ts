import type { Translated } from "../../translation";

export const desktopSignIn: Translated = {
  withBrowser: "Prijavi se u pregledaču",
  withBrowserHint: "U pregledaču možete da koristite svoj pristupni ključ.",
  starting: "Otvara se pregledač…",
  waitingTitle: "Nastavite u pregledaču",
  waitingBody:
    "Prijavite se tamo i odobrite ovaj kôd. Zatim ćete i u ovom prozoru biti automatski prijavljeni.",
  code: "Kôd",
  openAgain: "Ponovo otvori pregledač",
  cancel: "Otkaži",
  denied: "Prijava je odbijena u pregledaču.",
  expired: "Kôd je istekao pre odobrenja.",
  failed: "Prijava nije pokrenuta. Proverite vezu i pokušajte ponovo.",
  tryAgain: "Pokušaj ponovo",
  approval: {
    title: "Prijava u aplikaciju za računar",
    signInFirst: "Prvo se prijavite ovde. Zatim odobrite kôd koji prikazuje aplikacija za računar.",
    body: "Aplikacija Novogent za računar traži prijavu kao {{name}}. Odobrite samo ako vaša aplikacija upravo sada prikazuje isti ovaj kôd.",
    approve: "Odobri",
    deny: "Odbij",
    working: "Čuva se…",
    approved: "Prijavljeni ste u aplikaciju za računar. Možete da zatvorite ovu stranicu.",
    denied: "Odbijeno. Aplikacija za računar ostaje odjavljena.",
    invalid: "Ovaj kôd ne važi. Počnite ponovo u aplikaciji za računar.",
    expired: "Ovaj kôd je istekao. Počnite ponovo u aplikaciji za računar.",
    used: "Ovaj kôd je već iskorišćen. Ako treba, počnite ponovo u aplikaciji za računar.",
    enterCode: "Kôd iz aplikacije za računar",
    continue: "Nastavi",
    loadFailed: "Kôd nije proveren. Pokušajte ponovo.",
  },
};
