import type { Translated } from "../../translation";

export const desktopSignIn: Translated = {
  withBrowser: "Conectează-te din browser",
  withBrowserHint: "Browserul îți poate folosi cheia de acces.",
  starting: "Se deschide browserul…",
  waitingTitle: "Continuă în browser",
  waitingBody:
    "Conectează-te acolo și aprobă acest cod. Fereastra de aici se conectează apoi automat.",
  code: "Cod",
  openAgain: "Deschide din nou browserul",
  cancel: "Anulează",
  denied: "Conectarea a fost refuzată în browser.",
  expired: "Codul a expirat înainte să fie aprobat.",
  failed: "Nu s-a putut începe conectarea. Verifică conexiunea și încearcă din nou.",
  tryAgain: "Reîncearcă",
  approval: {
    title: "Conectare în aplicația desktop",
    signInFirst: "Întâi conectează-te aici. Apoi aprobă codul afișat de aplicația desktop.",
    body: "Aplicația desktop Novogent vrea să se conecteze la contul {{name}}. Aprobă doar dacă aplicația ta afișează chiar acum același cod.",
    approve: "Aprobă",
    deny: "Refuză",
    working: "Se salvează…",
    approved: "Aplicația desktop s-a conectat. Poți închide pagina.",
    denied: "Ai refuzat. Aplicația desktop rămâne deconectată.",
    invalid: "Codul nu funcționează. Ia-o de la capăt în aplicația desktop.",
    expired: "Codul a expirat. Ia-o de la capăt în aplicația desktop.",
    used: "Codul a fost deja folosit. Dacă este nevoie, ia-o de la capăt în aplicația desktop.",
    enterCode: "Codul din aplicația desktop",
    continue: "Continuă",
    loadFailed: "Nu s-a putut verifica codul. Încearcă din nou.",
  },
};
