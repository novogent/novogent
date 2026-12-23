import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Mēģināt vēlreiz",
  loadFailed: "Daļu lapas neizdevās ielādēt.",
  loading: "Ielādē…",
  refreshing: "Ielādē lapu vēlreiz…",
  back: "Atpakaļ",
  close: "Aizvērt",
  fullScreen: "Pilnekrāna režīms",
  search: "Meklēt",
  noMatch: "Meklējot „{{query}}”, nekas nav atrasts",
  serverDays: "Dienas šeit skaita pēc servera laika ({{zone}}).",
  colour: {
    system: "Atvērt krāsu atlasītāju",
    label: "Pielāgota krāsa, hex vai rgb formātā",
    placeholder: "Sava krāsa, piemēram, #0ea5e9",
    invalid: "Ierakstiet krāsu, piemēram, #0ea5e9 vai rgb(14, 165, 233).",
  },
  time: {
    hour: "Stunda",
    minute: "Minūte",
    half: "AM vai PM",
  },
  date: {
    previousMonth: "Iepriekšējais mēnesis",
    nextMonth: "Nākamais mēnesis",
  },
};
