import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Újra",
  loadFailed: "Az oldal egy része nem töltődött be.",
  loading: "Betöltés…",
  refreshing: "Oldal újratöltése…",
  back: "Vissza",
  close: "Bezárás",
  fullScreen: "Teljes képernyő",
  search: "Keresés",
  noMatch: "Nincs találat erre: „{{query}}”.",
  serverDays: "Itt a napok a szerver idejét követik ({{zone}}).",
  colour: {
    system: "Színválasztó megnyitása",
    label: "Egyéni szín, hex vagy rgb formában",
    placeholder: "Egyéni, például #0ea5e9",
    invalid: "Írj be egy színt, például #0ea5e9 vagy rgb(14, 165, 233).",
  },
  time: {
    hour: "Óra",
    minute: "Perc",
    half: "Délelőtt vagy délután",
  },
  date: {
    previousMonth: "Előző hónap",
    nextMonth: "Következő hónap",
  },
};
