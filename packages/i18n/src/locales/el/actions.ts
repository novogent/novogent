import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Τι έκανε το Bot {{name}}",
  openNote_one: "Την τελευταία ημέρα",
  openNote_other: "Τις τελευταίες {{count}} ημέρες",
  title: "Τι έκανε το Bot {{name}}",
  intro_one:
    "Κάθε εργαλείο που χρησιμοποίησε το Bot {{name}} και πότε, με τα νεότερα πρώτα. Το Novogent κρατάει μόνο μια σύντομη σύνοψη, για {{count}} ημέρα.",
  intro_other:
    "Κάθε εργαλείο που χρησιμοποίησε το Bot {{name}} και πότε, με τα νεότερα πρώτα. Το Novogent κρατάει μόνο μια σύντομη σύνοψη, για {{count}} ημέρες.",
  empty_one: "{{name}} δεν χρησιμοποίησε εργαλεία την τελευταία ημέρα.",
  empty_other: "{{name}} δεν χρησιμοποίησε εργαλεία τις τελευταίες {{count}} ημέρες.",
  loadFailed: "Οι ενέργειες του Bot {{name}} δεν φορτώνουν αυτή τη στιγμή.",
  error: "Απέτυχε",
  blocked: "Διακόπηκε πριν εκτελεστεί",
  private: "Στη συνομιλία κάποιου άλλου",
  earlier: "Εμφάνιση παλιότερων",
};
