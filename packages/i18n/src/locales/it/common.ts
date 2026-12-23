import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Riprova",
  loadFailed: "Una parte della pagina non si è caricata.",
  loading: "Caricamento…",
  refreshing: "La pagina si sta ricaricando…",
  back: "Indietro",
  close: "Chiudi",
  fullScreen: "Schermo intero",
  search: "Cerca",
  noMatch: "Nessun risultato per “{{query}}”",
  serverDays: "Qui i giorni seguono l’orologio del server ({{zone}}).",
  colour: {
    system: "Apri il selettore dei colori",
    label: "Colore personalizzato, in formato hex o rgb",
    placeholder: "Personalizzato, per esempio #0ea5e9",
    invalid: "Scrivi un colore come #0ea5e9 o rgb(14, 165, 233).",
  },
  time: {
    hour: "Ora",
    minute: "Minuto",
    half: "AM o PM",
  },
  date: {
    previousMonth: "Mese precedente",
    nextMonth: "Mese successivo",
  },
};
