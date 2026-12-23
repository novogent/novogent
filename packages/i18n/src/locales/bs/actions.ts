import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Aktivnost Bota {{name}}",
  openNote_one: "Posljednji {{count}} dan",
  openNote_few: "Posljednja {{count}} dana",
  openNote_other: "Posljednjih {{count}} dana",
  title: "Aktivnost Bota {{name}}",
  intro_one:
    "Svaki alat koji {{name}} koristi i kada, od najnovijeg. Novogent čuva samo kratak sažetak, {{count}} dan.",
  intro_few:
    "Svaki alat koji {{name}} koristi i kada, od najnovijeg. Novogent čuva samo kratak sažetak, {{count}} dana.",
  intro_other:
    "Svaki alat koji {{name}} koristi i kada, od najnovijeg. Novogent čuva samo kratak sažetak, {{count}} dana.",
  empty_one: "Bot {{name}} nije koristio alate posljednji {{count}} dan.",
  empty_few: "Bot {{name}} nije koristio alate posljednja {{count}} dana.",
  empty_other: "Bot {{name}} nije koristio alate posljednjih {{count}} dana.",
  loadFailed: "Aktivnost Bota {{name}} se trenutno ne može učitati.",
  error: "Nije uspjelo",
  blocked: "Zaustavljeno prije izvršavanja",
  private: "U tuđem razgovoru",
  earlier: "Prikaži ranije",
};
