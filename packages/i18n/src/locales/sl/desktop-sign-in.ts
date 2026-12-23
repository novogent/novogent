import type { Translated } from "../../translation";

export const desktopSignIn: Translated = {
  withBrowser: "Prijava z brskalnikom",
  withBrowserHint: "V brskalniku lahko uporabite ključ za dostop.",
  starting: "Odpiranje brskalnika…",
  waitingTitle: "Nadaljujte v brskalniku",
  waitingBody: "Tam se prijavite in odobrite to kodo. V tem oknu bo prijava samodejna.",
  code: "Koda",
  openAgain: "Znova odpri brskalnik",
  cancel: "Prekliči",
  denied: "Prijava je bila v brskalniku zavrnjena.",
  expired: "Koda je potekla, preden je bila odobrena.",
  failed: "Prijave ni bilo mogoče začeti. Preverite povezavo in poskusite znova.",
  tryAgain: "Poskusi znova",
  approval: {
    title: "Prijava v namizno aplikacijo",
    signInFirst:
      "Najprej se prijavite tukaj. Nato odobrite kodo, ki jo prikazuje namizna aplikacija.",
    body: "Namizna aplikacija Novogent zahteva prijavo z računom {{name}}. Odobrite samo, če namizna aplikacija ta trenutek prikazuje isto kodo.",
    approve: "Odobri",
    deny: "Zavrni",
    working: "Shranjevanje…",
    approved: "Prijava v namizno aplikacijo je uspela. To stran lahko zaprete.",
    denied: "Zavrnjeno. V namizni aplikaciji niste prijavljeni.",
    invalid: "Ta koda ne deluje. Začnite znova v namizni aplikaciji.",
    expired: "Ta koda je potekla. Začnite znova v namizni aplikaciji.",
    used: "Ta koda je že bila uporabljena. Če je treba, začnite znova v namizni aplikaciji.",
    enterCode: "Koda iz namizne aplikacije",
    continue: "Nadaljuj",
    loadFailed: "Kode ni bilo mogoče preveriti. Poskusite znova.",
  },
};
