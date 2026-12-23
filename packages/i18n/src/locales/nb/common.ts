import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Prøv igjen",
  loadFailed: "Deler av denne siden ble ikke lastet inn.",
  loading: "Laster inn…",
  refreshing: "Laster inn siden på nytt…",
  back: "Tilbake",
  close: "Lukk",
  fullScreen: "Fullskjerm",
  search: "Søk",
  noMatch: "Ingen treff på «{{query}}»",
  serverDays: "Dagene her følger klokken på serveren ({{zone}}).",
  colour: {
    system: "Åpne fargevelgeren",
    label: "Egen farge, som hex eller rgb",
    placeholder: "Egen, f.eks. #0ea5e9",
    invalid: "Skriv en farge som #0ea5e9 eller rgb(14, 165, 233).",
  },
  time: {
    hour: "Time",
    minute: "Minutt",
    half: "AM eller PM",
  },
  date: {
    previousMonth: "Forrige måned",
    nextMonth: "Neste måned",
  },
};
