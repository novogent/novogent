import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Działania Bota {{name}}",
  openNote_one: "Ostatni dzień",
  openNote_few: "Ostatnie {{count}} dni",
  openNote_many: "Ostatnie {{count}} dni",
  openNote_other: "Ostatnie {{count}} dnia",
  title: "Działania Bota {{name}}",
  intro_one:
    "Narzędzia, których używa {{name}}, z godziną użycia, od najnowszych. Novogent przechowuje tylko krótkie podsumowanie, przez {{count}} dzień.",
  intro_few:
    "Narzędzia, których używa {{name}}, z godziną użycia, od najnowszych. Novogent przechowuje tylko krótkie podsumowanie, przez {{count}} dni.",
  intro_many:
    "Narzędzia, których używa {{name}}, z godziną użycia, od najnowszych. Novogent przechowuje tylko krótkie podsumowanie, przez {{count}} dni.",
  intro_other:
    "Narzędzia, których używa {{name}}, z godziną użycia, od najnowszych. Novogent przechowuje tylko krótkie podsumowanie, przez {{count}} dnia.",
  empty_one: "Bot {{name}} nie użył żadnego narzędzia w ciągu ostatniego dnia.",
  empty_few: "Bot {{name}} nie użył żadnego narzędzia w ciągu ostatnich {{count}} dni.",
  empty_many: "Bot {{name}} nie użył żadnego narzędzia w ciągu ostatnich {{count}} dni.",
  empty_other: "Bot {{name}} nie użył żadnego narzędzia w ciągu ostatnich {{count}} dnia.",
  loadFailed: "Teraz nie można wczytać działań Bota {{name}}.",
  error: "Nie powiodło się",
  blocked: "Zatrzymano przed uruchomieniem",
  private: "W rozmowie innej osoby",
  earlier: "Pokaż wcześniejsze",
};
