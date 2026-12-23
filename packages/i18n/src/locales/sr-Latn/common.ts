import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Pokušaj ponovo",
  loadFailed: "Deo ove stranice nije učitan.",
  loading: "Učitava se…",
  refreshing: "Stranica se ponovo učitava…",
  back: "Nazad",
  close: "Zatvori",
  fullScreen: "Ceo ekran",
  search: "Pretraži",
  noMatch: "Nema rezultata za „{{query}}“",
  serverDays: "Dani se ovde računaju po satu servera ({{zone}}).",
  colour: {
    system: "Otvori birač boja",
    label: "Posebna boja, kao hex ili rgb",
    placeholder: "Posebna, npr. #0ea5e9",
    invalid: "Unesite boju kao #0ea5e9 ili rgb(14, 165, 233).",
  },
  time: {
    hour: "Sat",
    minute: "Minut",
    half: "Pre ili posle podne",
  },
  date: {
    previousMonth: "Prethodni mesec",
    nextMonth: "Sledeći mesec",
  },
};
