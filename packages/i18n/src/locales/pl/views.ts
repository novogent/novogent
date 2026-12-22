import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Widoki",
  intro:
    "Strony, które Boty zapisały, żeby dany rodzaj wyniku zawsze pokazywać tak samo. Odpowiedź przechowuje tylko swoje dane, więc wygląda tak jak w chwili napisania, nawet gdy jej widok się zmieni.",
  rowDetail: "Jak Boty pokazują powtarzające się wyniki",
  count_one: "{{count}} widok",
  count_few: "{{count}} widoki",
  count_many: "{{count}} widoków",
  count_other: "{{count}} widoku",
  empty:
    "Nie ma jeszcze widoków. Poproś Bota, żeby jakiś wynik pokazywał zawsze w ten sam sposób, na przykład wyniki reklam według kampanii, a zapisze widok tutaj.",
  loadError: "Nie udało się wczytać widoków.",
  sample: "Z przykładowymi danymi",
  name: "Nazwa w odpowiedziach",
  fields: "Dane, które odczytuje",
  by: "Dodane przez: {{name}}",
  changed: "Zmieniono: {{when}}",
  someone: "ktoś",
  remove: "Usuń",
  removed: "Usunięto: {{view}}. Odpowiedzi, które już z niego korzystają, się nie zmienią.",
  removeFailed: "Nie udało się usunąć widoku.",
  recentChanges: "Ostatnie zmiany w widokach",
  ready: {
    title: "Gotowe widoki",
    note: "Dodaj widok, a każdy Bot będzie mógł pokazywać w nim swoje wyniki.",
    add: "Dodaj",
    added: "Dodano: {{view}}. Może z niego korzystać każdy Bot.",
    addFailed: "Nie udało się dodać widoku „{{view}}”. Spróbuj ponownie.",
  },
};
