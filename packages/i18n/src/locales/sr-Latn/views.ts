import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Prikazi",
  intro:
    "Stranice koje su vaši Botovi napravili da istu vrstu rezultata uvek pokažu na isti način. Odgovor čuva samo svoje podatke, pa ostaje kakav je bio i kad se njegov prikaz kasnije promeni.",
  rowDetail: "Kako Botovi pokazuju rezultate koji se ponavljaju",
  count_one: "{{count}} prikaz",
  count_few: "{{count}} prikaza",
  count_other: "{{count}} prikaza",
  empty:
    "Još nema prikaza. Zatražite od Bota da neki rezultat uvek pokazuje na isti način, na primer rezultate oglasa po kampanjama, i on će prikaz sačuvati ovde.",
  loadError: "Prikazi nisu učitani.",
  sample: "Sa probnim podacima",
  name: "Naziv u odgovorima",
  fields: "Podaci koje čita",
  by: "Autor: {{name}}",
  changed: "Promenjeno: {{when}}",
  someone: "neko",
  remove: "Ukloni",
  removed: "Prikaz „{{view}}“ je uklonjen. U odgovorima u kojima već stoji ostaje kakav je bio.",
  removeFailed: "Prikaz nije uklonjen.",
  recentChanges: "Nedavne promene prikaza",
  ready: {
    title: "Gotovi prikazi",
    note: "Dodajte prikaz i svaki Bot će moći da ga koristi za svoje rezultate.",
    add: "Dodaj",
    added: "Prikaz „{{view}}“ je dodat. Sada može da ga koristi svaki Bot.",
    addFailed: "Prikaz „{{view}}“ nije dodat. Pokušajte ponovo.",
  },
};
