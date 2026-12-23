import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Vaated",
  intro:
    "Lehed, mille Botid on loonud, et näidata üht liiki tulemust iga kord ühtemoodi. Vastus hoiab alles ainult oma andmed ja näeb ka pärast vaate muutumist välja samasugune nagu kirjutamise ajal.",
  rowDetail: "Kuidas Botid korduvaid tulemusi näitavad",
  count_one: "{{count}} vaade",
  count_other: "{{count}} vaadet",
  empty:
    "Vaateid veel pole. Palu Botil mõnda tulemust alati ühel kindlal viisil näidata, näiteks reklaamitulemusi kampaaniate kaupa, ja ta lisab vaate siia.",
  loadError: "Vaateid ei õnnestunud laadida.",
  sample: "Näidisandmetega",
  name: "Nimi vastustes",
  fields: "Andmed, mida see loeb",
  by: "Lisas {{name}}",
  changed: "Muudetud: {{when}}",
  someone: "keegi",
  remove: "Eemalda",
  removed: "{{view}} eemaldatud. Vastustes, kus vaade juba on, jääb see alles.",
  removeFailed: "Vaadet ei õnnestunud eemaldada.",
  recentChanges: "Vaadete viimased muudatused",
  ready: {
    title: "Valmis vaated",
    note: "Lisa mõni ja iga Bot saab sellega oma tulemusi näidata.",
    add: "Lisa",
    added: "{{view}} lisatud. Nüüd saab seda kasutada iga Bot.",
    addFailed: "Vaadet {{view}} ei õnnestunud lisada. Proovi uuesti.",
  },
};
