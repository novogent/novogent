import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Rodiniai",
  intro:
    "Puslapiai, kuriuos Botai užregistravo, kad tos pačios rūšies rezultatą kaskart rodytų vienodai. Atsakyme saugomi tik jo duomenys, todėl jis atrodo taip, kaip buvo parašytas, net jei rodinys vėliau pasikeičia.",
  rowDetail: "Kaip Botai rodo pasikartojančius rezultatus",
  count_one: "{{count}} rodinys",
  count_few: "{{count}} rodiniai",
  count_many: "{{count}} rodinio",
  count_other: "{{count}} rodinių",
  empty:
    "Rodinių dar nėra. Paprašykite Boto kokį nors rezultatą visada rodyti vienodai, pvz., reklamos rezultatus pagal kampaniją, ir jis čia užregistruos rodinį.",
  loadError: "Nepavyko įkelti rodinių.",
  sample: "Su pavyzdiniais duomenimis",
  name: "Pavadinimas atsakymuose",
  fields: "Kokius duomenis skaito",
  by: "Užregistravo {{name}}",
  changed: "Pakeista: {{when}}",
  someone: "kažkas",
  remove: "Pašalinti",
  removed: "Rodinys „{{view}}“ pašalintas. Jau parašytuose atsakymuose jis liks.",
  removeFailed: "Nepavyko pašalinti rodinio.",
  recentChanges: "Naujausi rodinių pakeitimai",
  ready: {
    title: "Paruošti rodiniai",
    note: "Pridėkite rodinį, ir visi Botai galės juo rodyti savo rezultatus.",
    add: "Pridėti",
    added: "Rodinys „{{view}}“ pridėtas. Dabar jį gali naudoti visi Botai.",
    addFailed: "Nepavyko pridėti rodinio „{{view}}“. Bandykite dar kartą.",
  },
};
