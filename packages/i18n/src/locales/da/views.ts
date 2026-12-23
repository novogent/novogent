import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Visninger",
  intro:
    "Sider, som dine Bots har registreret for at vise en bestemt slags resultat på samme måde hver gang. Et svar gemmer kun sine egne tal, så det ser ud, som da det blev skrevet, også selv om visningen ændres.",
  rowDetail: "Sådan viser dine Bots resultater, der går igen",
  count_one: "{{count}} visning",
  count_other: "{{count}} visninger",
  empty:
    "Ingen visninger endnu. Bed en Bot om altid at vise et resultat på en bestemt måde, for eksempel annonceresultater pr. kampagne, så registrerer den visningen her.",
  loadError: "Visningerne kunne ikke hentes.",
  sample: "Med eksempeldata",
  name: "Navn i svar",
  fields: "Data, den læser",
  by: "Registreret af {{name}}",
  changed: "Ændret: {{when}}",
  someone: "nogen",
  remove: "Fjern",
  removed: "{{view}} er fjernet. De svar, der allerede bruger visningen, beholder den.",
  removeFailed: "Visningen kunne ikke fjernes.",
  recentChanges: "Seneste ændringer i visninger",
  ready: {
    title: "Færdiglavede visninger",
    note: "Tilføj en, så kan alle Bots bruge den til deres resultater.",
    add: "Tilføj",
    added: "{{view}} er tilføjet. Alle Bots kan bruge visningen nu.",
    addFailed: "{{view}} kunne ikke tilføjes. Prøv igen.",
  },
};
