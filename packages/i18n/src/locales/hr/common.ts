import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Pokušaj ponovno",
  loadFailed: "Dio ove stranice nije učitan.",
  loading: "Učitavanje…",
  refreshing: "Ponovno učitavanje stranice…",
  back: "Natrag",
  close: "Zatvori",
  fullScreen: "Cijeli zaslon",
  search: "Pretraži",
  noMatch: "Nema rezultata za „{{query}}”",
  serverDays: "Dani se ovdje računaju prema satu poslužitelja ({{zone}}).",
  colour: {
    system: "Otvori birač boja",
    label: "Vlastita boja, kao hex ili rgb",
    placeholder: "Vlastita, npr. #0ea5e9",
    invalid: "Upišite boju kao #0ea5e9 ili rgb(14, 165, 233).",
  },
  time: {
    hour: "Sat",
    minute: "Minuta",
    half: "Prijepodne ili poslijepodne",
  },
  date: {
    previousMonth: "Prethodni mjesec",
    nextMonth: "Sljedeći mjesec",
  },
};
