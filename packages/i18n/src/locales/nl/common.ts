import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Opnieuw proberen",
  loadFailed: "Een deel van deze pagina is niet geladen.",
  loading: "Laden…",
  refreshing: "Pagina opnieuw laden…",
  back: "Terug",
  close: "Sluiten",
  fullScreen: "Volledig scherm",
  search: "Zoeken",
  noMatch: "Niets gevonden voor “{{query}}”",
  serverDays: "De dagen volgen hier de klok van de server ({{zone}}).",
  colour: {
    system: "Kleurkiezer openen",
    label: "Eigen kleur, als hex of rgb",
    placeholder: "Eigen kleur, zoals #0ea5e9",
    invalid: "Schrijf een kleur als #0ea5e9 of rgb(14, 165, 233).",
  },
  time: {
    hour: "Uur",
    minute: "Minuut",
    half: "AM of PM",
  },
  date: {
    previousMonth: "Vorige maand",
    nextMonth: "Volgende maand",
  },
};
