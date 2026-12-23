import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Vizualizări",
  intro:
    "Pagini înregistrate de Boții tăi ca să arate mereu la fel un anumit tip de rezultat. Un răspuns își păstrează doar cifrele, așa că arată ca atunci când a fost scris, chiar dacă vizualizarea se modifică între timp.",
  rowDetail: "Cum arată Boții rezultatele care revin",
  count_one: "{{count}} vizualizare",
  count_few: "{{count}} vizualizări",
  count_other: "{{count}} de vizualizări",
  empty:
    "Nu ai încă nicio vizualizare. Cere-i unui Bot să arate mereu un rezultat într-un anumit fel, de exemplu rezultatele reclamelor pe campanii, iar Botul înregistrează vizualizarea aici.",
  loadError: "Nu s-au putut încărca vizualizările.",
  sample: "Cu datele ei de exemplu",
  name: "Nume în răspunsuri",
  fields: "Date pe care le citește",
  by: "Înregistrată de {{name}}",
  changed: "Modificată: {{when}}",
  someone: "cineva",
  remove: "Elimină",
  removed: "Ai eliminat {{view}}. Răspunsurile care o folosesc deja o păstrează.",
  removeFailed: "Nu s-a putut elimina vizualizarea.",
  recentChanges: "Modificări recente ale vizualizărilor",
  ready: {
    title: "Vizualizări gata de folosit",
    note: "Adaugă una și orice Bot își poate prezenta rezultatele cu ea.",
    add: "Adaugă",
    added: "Ai adăugat {{view}}. Acum o poate folosi orice Bot.",
    addFailed: "Nu s-a putut adăuga vizualizarea {{view}}. Încearcă din nou.",
  },
};
