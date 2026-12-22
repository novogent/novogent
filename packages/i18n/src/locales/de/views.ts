import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Ansichten",
  intro:
    "Seiten, mit denen deine Bots eine Art von Ergebnis immer gleich darstellen. Eine Antwort speichert nur ihre Zahlen und sieht deshalb auch dann noch aus wie am ersten Tag, wenn sich ihre Ansicht ändert.",
  rowDetail: "Wie Bots wiederkehrende Ergebnisse zeigen",
  count_one: "{{count}} Ansicht",
  count_other: "{{count}} Ansichten",
  empty:
    "Noch keine Ansichten. Bitte einen Bot, ein Ergebnis immer auf dieselbe Art zu zeigen, etwa Werbeergebnisse nach Kampagne. Dann erscheint die Ansicht hier.",
  loadError: "Die Ansichten konnten nicht geladen werden.",
  sample: "Mit Beispieldaten",
  name: "Name in Antworten",
  fields: "Verwendete Daten",
  by: "Hinzugefügt von {{name}}",
  changed: "Geändert: {{when}}",
  someone: "jemand",
  remove: "Entfernen",
  removed: "{{view}} entfernt. Bestehende Antworten behalten die Ansicht.",
  removeFailed: "Die Ansicht konnte nicht entfernt werden.",
  recentChanges: "Letzte Änderungen an Ansichten",
  ready: {
    title: "Fertige Ansichten",
    note: "Füge eine hinzu, und alle Bots können ihre Ergebnisse damit zeigen.",
    add: "Hinzufügen",
    added: "{{view}} hinzugefügt. Alle Bots können sie jetzt nutzen.",
    addFailed: "{{view}} konnte nicht hinzugefügt werden. Versuch es noch einmal.",
  },
};
