import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Yritä uudelleen",
  loadFailed: "Osaa sivusta ei voitu ladata.",
  loading: "Ladataan…",
  refreshing: "Ladataan sivua uudelleen…",
  back: "Takaisin",
  close: "Sulje",
  fullScreen: "Koko näyttö",
  search: "Hae",
  noMatch: "Ei tuloksia haulle ”{{query}}”",
  serverDays: "Päivät lasketaan tässä palvelimen ajan mukaan ({{zone}}).",
  colour: {
    system: "Avaa värivalitsin",
    label: "Oma väri hex- tai rgb-muodossa",
    placeholder: "Oma, kuten #0ea5e9",
    invalid: "Kirjoita väri muodossa #0ea5e9 tai rgb(14, 165, 233).",
  },
  time: {
    hour: "Tunnit",
    minute: "Minuutit",
    half: "AP tai IP",
  },
  date: {
    previousMonth: "Edellinen kuukausi",
    nextMonth: "Seuraava kuukausi",
  },
};
