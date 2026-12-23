import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Prikazi",
  intro:
    "Stranice koje su Botovi izradili da istu vrstu rezultata svaki put prikažu jednako. Odgovor čuva samo svoje podatke pa izgleda kao kad je napisan i nakon što se njegov prikaz promijeni.",
  rowDetail: "Kako Botovi prikazuju rezultate koji se ponavljaju",
  count_one: "{{count}} prikaz",
  count_few: "{{count}} prikaza",
  count_other: "{{count}} prikaza",
  empty:
    "Još nema prikaza. Zatražite od Bota da neki rezultat uvijek prikazuje na isti način, npr. rezultate oglasa po kampanji, i on će ovdje dodati prikaz.",
  loadError: "Prikazi nisu učitani.",
  sample: "S oglednim podacima",
  name: "Naziv u odgovorima",
  fields: "Podaci koje čita",
  by: "Autor: {{name}}",
  changed: "Promjena: {{when}}",
  someone: "netko",
  remove: "Ukloni",
  removed: "Uklonjeno: {{view}}. Odgovori koji već imaju taj prikaz zadržavaju ga.",
  removeFailed: "Prikaz nije uklonjen.",
  recentChanges: "Nedavne promjene prikaza",
  ready: {
    title: "Gotovi prikazi",
    note: "Dodajte prikaz i svaki će Bot moći njime prikazati svoje rezultate.",
    add: "Dodaj",
    added: "Dodano: {{view}}. Sada ga može koristiti svaki Bot.",
    addFailed: "Prikaz {{view}} nije dodan. Pokušajte ponovno.",
  },
};
