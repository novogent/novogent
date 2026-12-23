import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Reîncearcă",
  loadFailed: "O parte din pagină nu s-a încărcat.",
  loading: "Se încarcă…",
  refreshing: "Se reîncarcă pagina…",
  back: "Înapoi",
  close: "Închide",
  fullScreen: "Ecran complet",
  search: "Caută",
  noMatch: "Niciun rezultat pentru „{{query}}”",
  serverDays: "Zilele de aici urmează ora serverului ({{zone}}).",
  colour: {
    system: "Deschide selectorul de culori",
    label: "Culoare personalizată, în format hex sau rgb",
    placeholder: "Personalizată, de exemplu #0ea5e9",
    invalid: "Scrie o culoare de forma #0ea5e9 sau rgb(14, 165, 233).",
  },
  time: {
    hour: "Ora",
    minute: "Minutul",
    half: "AM sau PM",
  },
  date: {
    previousMonth: "Luna anterioară",
    nextMonth: "Luna următoare",
  },
};
