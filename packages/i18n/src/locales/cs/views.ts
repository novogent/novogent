import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Zobrazení",
  intro:
    "Stránky, které si Boti připravili, aby určitý typ výsledku ukazovali vždy stejně. Odpověď si nese jen svá data, takže vypadá pořád jako v době, kdy vznikla, i když se zobrazení později změní.",
  rowDetail: "Jak Boti ukazují opakované výsledky",
  count_one: "{{count}} zobrazení",
  count_few: "{{count}} zobrazení",
  count_many: "{{count}} zobrazení",
  count_other: "{{count}} zobrazení",
  empty:
    "Zatím žádná zobrazení. Řekněte Botovi, ať nějaký výsledek ukazuje vždy stejně, třeba výsledky reklam podle kampaní, a on sem zobrazení přidá.",
  loadError: "Zobrazení se nepodařilo načíst.",
  sample: "S ukázkovými daty",
  name: "Název v odpovědích",
  fields: "Data, která čte",
  by: "Autor: {{name}}",
  changed: "Změněno: {{when}}",
  someone: "někdo",
  remove: "Odebrat",
  removed: "Odebráno: {{view}}. V hotových odpovědích zobrazení zůstává.",
  removeFailed: "Zobrazení se nepodařilo odebrat.",
  recentChanges: "Poslední změny zobrazení",
  ready: {
    title: "Připravená zobrazení",
    note: "Přidejte některé a každý Bot v něm může ukazovat své výsledky.",
    add: "Přidat",
    added: "Přidáno: {{view}}. Používat ho může každý Bot.",
    addFailed: "Zobrazení {{view}} se nepodařilo přidat. Zkuste to znovu.",
  },
};
