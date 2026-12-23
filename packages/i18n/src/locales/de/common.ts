import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Erneut versuchen",
  loadFailed: "Ein Teil dieser Seite wurde nicht geladen.",
  loading: "Wird geladen…",
  refreshing: "Seite wird neu geladen…",
  back: "Zurück",
  close: "Schließen",
  fullScreen: "Vollbild",
  search: "Suchen",
  noMatch: "Nichts gefunden für „{{query}}“",
  serverDays: "Die Tage hier richten sich nach der Uhr des Servers ({{zone}}).",
  colour: {
    system: "Farbauswahl öffnen",
    label: "Eigene Farbe, als Hex- oder RGB-Wert",
    placeholder: "Eigene, z. B. #0ea5e9",
    invalid: "Gib eine Farbe wie #0ea5e9 oder rgb(14, 165, 233) ein.",
  },
  time: {
    hour: "Stunde",
    minute: "Minute",
    half: "Vormittags oder nachmittags",
  },
  date: {
    previousMonth: "Vorheriger Monat",
    nextMonth: "Nächster Monat",
  },
};
