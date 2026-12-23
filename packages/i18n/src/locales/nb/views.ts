import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Visninger",
  intro:
    "Sider Botene dine har registrert for å vise én type resultat på samme måte hver gang. Et svar lagrer bare tallene sine, så det ser ut som da det ble skrevet, også når visningen endres senere.",
  rowDetail: "Slik viser Botene resultater som går igjen",
  count_one: "{{count}} visning",
  count_other: "{{count}} visninger",
  empty:
    "Ingen visninger ennå. Be en Bot alltid vise et resultat på en bestemt måte, for eksempel annonseresultater per kampanje, så registrerer den visningen her.",
  loadError: "Kunne ikke laste inn visningene.",
  sample: "Med eksempeldata",
  name: "Navn i svar",
  fields: "Data den leser",
  by: "Registrert av {{name}}",
  changed: "Endret: {{when}}",
  someone: "noen",
  remove: "Fjern",
  removed: "{{view}} er fjernet. Svar som allerede bruker visningen, beholder den.",
  removeFailed: "Kunne ikke fjerne visningen.",
  recentChanges: "Siste endringer i visninger",
  ready: {
    title: "Ferdiglagde visninger",
    note: "Legg til en, så kan alle Boter vise resultatene sine med den.",
    add: "Legg til",
    added: "{{view}} er lagt til. Alle Boter kan bruke visningen nå.",
    addFailed: "Kunne ikke legge til {{view}}. Prøv igjen.",
  },
};
