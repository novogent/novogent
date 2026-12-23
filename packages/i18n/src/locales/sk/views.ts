import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Zobrazenia",
  intro:
    "Stránky, ktoré si vaše Boty uložili, aby určitý druh výsledku ukazovali vždy rovnako. Odpoveď si nesie iba svoje údaje, takže aj po zmene zobrazenia vyzerá tak, ako keď vznikla.",
  rowDetail: "Ako Boty ukazujú opakujúce sa výsledky",
  count_one: "{{count}} zobrazenie",
  count_few: "{{count}} zobrazenia",
  count_many: "{{count}} zobrazenia",
  count_other: "{{count}} zobrazení",
  empty:
    "Zatiaľ žiadne zobrazenia. Požiadajte Bota, aby určitý výsledok ukazoval vždy rovnako, napríklad výsledky reklám podľa kampaní, a zobrazenie sa uloží sem.",
  loadError: "Nepodarilo sa načítať zobrazenia.",
  sample: "S ukážkovými údajmi",
  name: "Názov v odpovediach",
  fields: "Údaje, ktoré číta",
  by: "Pridané: {{name}}",
  changed: "Zmenené: {{when}}",
  someone: "niekto",
  remove: "Odstrániť",
  removed: "Odstránené: {{view}}. V odpovediach, ktoré ho už používajú, zostane.",
  removeFailed: "Nepodarilo sa odstrániť zobrazenie.",
  recentChanges: "Posledné zmeny zobrazení",
  ready: {
    title: "Hotové zobrazenia",
    note: "Keď niektoré pridáte, svoje výsledky v ňom môže ukázať každý Bot.",
    add: "Pridať",
    added: "Pridané: {{view}}. Odteraz ho môže používať každý Bot.",
    addFailed: "Nepodarilo sa pridať zobrazenie „{{view}}“. Skúste to znova.",
  },
};
