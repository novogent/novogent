import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Δοκιμάστε ξανά",
  loadFailed: "Ένα μέρος της σελίδας δεν φορτώθηκε.",
  loading: "Φόρτωση…",
  refreshing: "Η σελίδα φορτώνει ξανά…",
  back: "Πίσω",
  close: "Κλείσιμο",
  fullScreen: "Πλήρης οθόνη",
  search: "Αναζήτηση",
  noMatch: "Κανένα αποτέλεσμα για «{{query}}»",
  serverDays: "Οι ημέρες εδώ ακολουθούν την ώρα του διακομιστή ({{zone}}).",
  colour: {
    system: "Άνοιγμα επιλογέα χρώματος",
    label: "Δικό σας χρώμα, σε hex ή rgb",
    placeholder: "Δικό σας, π.χ. #0ea5e9",
    invalid: "Γράψτε ένα χρώμα όπως #0ea5e9 ή rgb(14, 165, 233).",
  },
  time: {
    hour: "Ώρα",
    minute: "Λεπτά",
    half: "π.μ. ή μ.μ.",
  },
  date: {
    previousMonth: "Προηγούμενος μήνας",
    nextMonth: "Επόμενος μήνας",
  },
};
