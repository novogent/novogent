import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Försök igen",
  loadFailed: "En del av sidan kunde inte laddas.",
  loading: "Laddar…",
  refreshing: "Laddar om sidan…",
  back: "Tillbaka",
  close: "Stäng",
  fullScreen: "Helskärm",
  search: "Sök",
  noMatch: "Inga träffar på ”{{query}}”",
  serverDays: "Dagarna här följer serverns klocka ({{zone}}).",
  colour: {
    system: "Öppna färgväljaren",
    label: "Egen färg, som hex eller rgb",
    placeholder: "Egen, t.ex. #0ea5e9",
    invalid: "Skriv en färg som #0ea5e9 eller rgb(14, 165, 233).",
  },
  time: {
    hour: "Timme",
    minute: "Minut",
    half: "Förmiddag eller eftermiddag",
  },
  date: {
    previousMonth: "Föregående månad",
    nextMonth: "Nästa månad",
  },
};
