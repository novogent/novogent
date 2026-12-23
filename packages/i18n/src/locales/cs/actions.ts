import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Činnost Bota {{name}}",
  openNote_one: "Za poslední den",
  openNote_few: "Za poslední {{count}} dny",
  openNote_many: "Za posledních {{count}} dne",
  openNote_other: "Za posledních {{count}} dní",
  title: "Činnost Bota {{name}}",
  intro_one:
    "Které nástroje {{name}} používá a kdy, od nejnovějších. Novogent uchovává jen krátké shrnutí, a to {{count}} den.",
  intro_few:
    "Které nástroje {{name}} používá a kdy, od nejnovějších. Novogent uchovává jen krátké shrnutí, a to {{count}} dny.",
  intro_many:
    "Které nástroje {{name}} používá a kdy, od nejnovějších. Novogent uchovává jen krátké shrnutí, a to {{count}} dne.",
  intro_other:
    "Které nástroje {{name}} používá a kdy, od nejnovějších. Novogent uchovává jen krátké shrnutí, a to {{count}} dní.",
  empty_one: "Bot {{name}} za poslední den nepoužil žádný nástroj.",
  empty_few: "Bot {{name}} za poslední {{count}} dny nepoužil žádný nástroj.",
  empty_many: "Bot {{name}} za posledních {{count}} dne nepoužil žádný nástroj.",
  empty_other: "Bot {{name}} za posledních {{count}} dní nepoužil žádný nástroj.",
  loadFailed: "Činnost Bota {{name}} teď nejde načíst.",
  error: "Selhalo",
  blocked: "Zastaveno před spuštěním",
  private: "V konverzaci někoho jiného",
  earlier: "Zobrazit starší",
};
