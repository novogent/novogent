import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Pogledi",
  intro:
    "Strani, ki so jih Boti pripravili, da isto vrsto rezultata vedno prikažejo enako. Odgovor hrani samo svoje podatke, zato ostane tak, kot je bil ob nastanku, tudi če se pogled pozneje spremeni.",
  rowDetail: "Kako Boti prikazujejo ponavljajoče se rezultate",
  count_one: "{{count}} pogled",
  count_two: "{{count}} pogleda",
  count_few: "{{count}} pogledi",
  count_other: "{{count}} pogledov",
  empty:
    "Ni še pogledov. Recite Botu, naj neki rezultat vedno prikaže na določen način, na primer rezultate oglasov po kampanjah, in pogled se pojavi tukaj.",
  loadError: "Pogledov ni bilo mogoče naložiti.",
  sample: "Z vzorčnimi podatki",
  name: "Ime v odgovorih",
  fields: "Podatki, ki jih bere",
  by: "Avtor: {{name}}",
  changed: "Spremenjeno: {{when}}",
  someone: "nekdo",
  remove: "Odstrani",
  removed: "Odstranjeno: {{view}}. V odgovorih, kjer je že uporabljen, pogled ostane.",
  removeFailed: "Pogleda ni bilo mogoče odstraniti.",
  recentChanges: "Zadnje spremembe pogledov",
  ready: {
    title: "Vnaprej pripravljeni pogledi",
    note: "Dodajte pogled in vsak Bot lahko z njim prikaže svoje rezultate.",
    add: "Dodaj",
    added: "Dodano: {{view}}. Zdaj ga lahko uporablja vsak Bot.",
    addFailed: "Pogleda »{{view}}« ni bilo mogoče dodati. Poskusite znova.",
  },
};
