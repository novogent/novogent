import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Prikazi",
  intro:
    "Stranice koje su dodali vaši Botovi da istu vrstu rezultata uvijek prikažu na isti način. Svaki odgovor čuva svoje podatke, pa izgleda kao kad je napisan i ako se prikaz kasnije promijeni.",
  rowDetail: "Kako Botovi prikazuju rezultate koji se ponavljaju",
  count_one: "{{count}} prikaz",
  count_few: "{{count}} prikaza",
  count_other: "{{count}} prikaza",
  empty:
    "Još nema prikaza. Zatražite od Bota da neki rezultat uvijek prikazuje na isti način, npr. rezultate oglasa po kampanjama, i on će ovdje dodati prikaz.",
  loadError: "Prikazi nisu učitani.",
  sample: "S oglednim podacima",
  name: "Naziv u odgovorima",
  fields: "Podaci koje čita",
  by: "Autor: {{name}}",
  changed: "Promjena: {{when}}",
  someone: "neko",
  remove: "Ukloni",
  removed: "Uklonjen prikaz: {{view}}. Odgovori koji ga već koriste ostaju isti.",
  removeFailed: "Prikaz nije uklonjen.",
  recentChanges: "Nedavne promjene prikaza",
  ready: {
    title: "Gotovi prikazi",
    note: "Dodajte neki od njih i svaki Bot će moći u njemu prikazati svoje rezultate.",
    add: "Dodaj",
    added: "Dodan prikaz: {{view}}. Sada ga može koristiti svaki Bot.",
    addFailed: "Prikaz „{{view}}” nije dodan. Pokušajte ponovo.",
  },
};
