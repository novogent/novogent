import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Zkusit znovu",
  loadFailed: "Část této stránky se nepodařilo načíst.",
  loading: "Načítání…",
  refreshing: "Stránka se znovu načítá…",
  back: "Zpět",
  close: "Zavřít",
  fullScreen: "Celá obrazovka",
  search: "Hledat",
  noMatch: "Pro „{{query}}“ se nic nenašlo",
  serverDays: "Dny se tu počítají podle času serveru ({{zone}}).",
  colour: {
    system: "Otevřít výběr barvy",
    label: "Vlastní barva v zápisu hex nebo rgb",
    placeholder: "Vlastní, třeba #0ea5e9",
    invalid: "Zapište barvu jako #0ea5e9 nebo rgb(14, 165, 233).",
  },
  time: {
    hour: "Hodina",
    minute: "Minuta",
    half: "Dopoledne nebo odpoledne",
  },
  date: {
    previousMonth: "Předchozí měsíc",
    nextMonth: "Další měsíc",
  },
};
