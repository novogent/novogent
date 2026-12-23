import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Spróbuj ponownie",
  loadFailed: "Nie udało się wczytać części tej strony.",
  loading: "Wczytywanie…",
  refreshing: "Odświeżanie strony…",
  back: "Wstecz",
  close: "Zamknij",
  fullScreen: "Pełny ekran",
  search: "Szukaj",
  noMatch: "Brak wyników dla „{{query}}”",
  serverDays: "Dni liczone są tu według zegara serwera ({{zone}}).",
  colour: {
    system: "Otwórz próbnik kolorów",
    label: "Własny kolor, w zapisie hex lub rgb",
    placeholder: "Własny, np. #0ea5e9",
    invalid: "Wpisz kolor w zapisie #0ea5e9 lub rgb(14, 165, 233).",
  },
  time: {
    hour: "Godzina",
    minute: "Minuta",
    half: "AM lub PM",
  },
  date: {
    previousMonth: "Poprzedni miesiąc",
    nextMonth: "Następny miesiąc",
  },
};
