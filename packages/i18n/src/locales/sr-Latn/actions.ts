import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Šta je uradio Bot {{name}}",
  openNote_one: "Poslednji {{count}} dan",
  openNote_few: "Poslednja {{count}} dana",
  openNote_other: "Poslednjih {{count}} dana",
  title: "Šta je uradio Bot {{name}}",
  intro_one:
    "Koje je alatke Bot {{name}} koristio i kada, od najnovije. Novogent čuva samo kratak pregled, i to {{count}} dan.",
  intro_few:
    "Koje je alatke Bot {{name}} koristio i kada, od najnovije. Novogent čuva samo kratak pregled, i to {{count}} dana.",
  intro_other:
    "Koje je alatke Bot {{name}} koristio i kada, od najnovije. Novogent čuva samo kratak pregled, i to {{count}} dana.",
  empty_one: "Bot {{name}} nije koristio nijednu alatku u poslednji {{count}} dan.",
  empty_few: "Bot {{name}} nije koristio nijednu alatku u poslednja {{count}} dana.",
  empty_other: "Bot {{name}} nije koristio nijednu alatku u poslednjih {{count}} dana.",
  loadFailed: "Aktivnosti Bota {{name}} trenutno ne mogu da se učitaju.",
  error: "Nije uspelo",
  blocked: "Zaustavljeno pre pokretanja",
  private: "U tuđem ćaskanju",
  earlier: "Prikaži starije",
};
