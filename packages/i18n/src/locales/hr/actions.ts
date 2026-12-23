import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Radnje Bota {{name}}",
  openNote_one: "Posljednji {{count}} dan",
  openNote_few: "Posljednja {{count}} dana",
  openNote_other: "Posljednjih {{count}} dana",
  title: "Radnje Bota {{name}}",
  intro_one:
    "Svi alati koje {{name}} koristi i kada, od najnovijeg. Novogent čuva samo kratak sažetak, {{count}} dan.",
  intro_few:
    "Svi alati koje {{name}} koristi i kada, od najnovijeg. Novogent čuva samo kratak sažetak, {{count}} dana.",
  intro_other:
    "Svi alati koje {{name}} koristi i kada, od najnovijeg. Novogent čuva samo kratak sažetak, {{count}} dana.",
  empty_one: "Bot {{name}} nije koristio nijedan alat u posljednji {{count}} dan.",
  empty_few: "Bot {{name}} nije koristio nijedan alat u posljednja {{count}} dana.",
  empty_other: "Bot {{name}} nije koristio nijedan alat u posljednjih {{count}} dana.",
  loadFailed: "Popis radnji Bota {{name}} trenutačno se ne može učitati.",
  error: "Nije uspjelo",
  blocked: "Zaustavljeno prije izvršavanja",
  private: "U tuđem razgovoru",
  earlier: "Prikaži starije",
};
