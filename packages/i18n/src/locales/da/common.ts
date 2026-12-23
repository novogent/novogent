import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Prøv igen",
  loadFailed: "En del af siden kunne ikke hentes.",
  loading: "Indlæser…",
  refreshing: "Genindlæser siden…",
  back: "Tilbage",
  close: "Luk",
  fullScreen: "Fuld skærm",
  search: "Søg",
  noMatch: "Ingen resultater for “{{query}}”",
  serverDays: "Dagene her følger serverens ur ({{zone}}).",
  colour: {
    system: "Åbn farvevælgeren",
    label: "Egen farve som hex eller rgb",
    placeholder: "Egen farve, f.eks. #0ea5e9",
    invalid: "Skriv en farve som #0ea5e9 eller rgb(14, 165, 233).",
  },
  time: {
    hour: "Time",
    minute: "Minut",
    half: "AM eller PM",
  },
  date: {
    previousMonth: "Forrige måned",
    nextMonth: "Næste måned",
  },
};
