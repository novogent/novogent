import type { Translated } from "../../translation";

export const desktopSignIn: Translated = {
  withBrowser: "Pierakstīties pārlūkā",
  withBrowserHint: "Pārlūkā varat izmantot piekļuves atslēgu.",
  starting: "Atver pārlūku…",
  waitingTitle: "Turpiniet pārlūkā",
  waitingBody:
    "Pierakstieties tur un apstipriniet šo kodu. Šajā logā pierakstīšanās notiks automātiski.",
  code: "Kods",
  openAgain: "Atvērt pārlūku vēlreiz",
  cancel: "Atcelt",
  denied: "Pierakstīšanās pārlūkā tika noraidīta.",
  expired: "Koda derīgums beidzās, pirms tas tika apstiprināts.",
  failed: "Neizdevās sākt pierakstīšanos. Pārbaudiet savienojumu un mēģiniet vēlreiz.",
  tryAgain: "Mēģināt vēlreiz",
  approval: {
    title: "Pierakstīties datora lietotnē",
    signInFirst:
      "Vispirms pierakstieties šeit. Pēc tam apstipriniet kodu, ko rāda datora lietotne.",
    body: "Novogent datora lietotne vēlas pierakstīties kontā {{name}}. Apstipriniet tikai tad, ja datora lietotnē pašlaik redzat tieši šo kodu.",
    approve: "Apstiprināt",
    deny: "Noraidīt",
    working: "Saglabā…",
    approved: "Pierakstīšanās datora lietotnē pabeigta. Šo lapu varat aizvērt.",
    denied: "Noraidīts. Datora lietotne kontam nepiekļūs.",
    invalid: "Šis kods neder. Sāciet no jauna datora lietotnē.",
    expired: "Šī koda derīgums beidzies. Sāciet no jauna datora lietotnē.",
    used: "Šis kods jau ir izmantots. Ja vajag, sāciet no jauna datora lietotnē.",
    enterCode: "Kods no datora lietotnes",
    continue: "Turpināt",
    loadFailed: "Neizdevās pārbaudīt kodu. Mēģiniet vēlreiz.",
  },
};
