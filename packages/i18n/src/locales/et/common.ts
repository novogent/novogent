import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Proovi uuesti",
  loadFailed: "Osa sellest lehest jäi laadimata.",
  loading: "Laadimine…",
  refreshing: "Lehe uuesti laadimine…",
  back: "Tagasi",
  close: "Sulge",
  fullScreen: "Täisekraan",
  search: "Otsi",
  noMatch: "Otsingule „{{query}}“ ei leitud vasteid",
  serverDays: "Päevi arvestatakse siin serveri kella järgi ({{zone}}).",
  colour: {
    system: "Ava värvivalija",
    label: "Oma värv, hex- või rgb-kujul",
    placeholder: "Oma värv, nt #0ea5e9",
    invalid: "Kirjuta värv kujul #0ea5e9 või rgb(14, 165, 233).",
  },
  time: {
    hour: "Tund",
    minute: "Minut",
    half: "Enne või pärast lõunat",
  },
  date: {
    previousMonth: "Eelmine kuu",
    nextMonth: "Järgmine kuu",
  },
};
