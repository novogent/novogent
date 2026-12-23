import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Ce a făcut {{name}}",
  openNote_one: "Ultima zi",
  openNote_few: "Ultimele {{count}} zile",
  openNote_other: "Ultimele {{count}} de zile",
  title: "Ce a făcut {{name}}",
  intro_one:
    "Fiecare instrument folosit de {{name}} și când anume, începând cu cele mai recente. Novogent păstrează doar un scurt rezumat, timp de o zi.",
  intro_few:
    "Fiecare instrument folosit de {{name}} și când anume, începând cu cele mai recente. Novogent păstrează doar un scurt rezumat, timp de {{count}} zile.",
  intro_other:
    "Fiecare instrument folosit de {{name}} și când anume, începând cu cele mai recente. Novogent păstrează doar un scurt rezumat, timp de {{count}} de zile.",
  empty_one: "{{name}} nu a folosit niciun instrument în ultima zi.",
  empty_few: "{{name}} nu a folosit niciun instrument în ultimele {{count}} zile.",
  empty_other: "{{name}} nu a folosit niciun instrument în ultimele {{count}} de zile.",
  loadFailed: "Activitatea Botului {{name}} nu se poate încărca momentan.",
  error: "Eșuat",
  blocked: "Oprit înainte să ruleze",
  private: "În conversația altcuiva",
  earlier: "Afișează mai vechi",
};
