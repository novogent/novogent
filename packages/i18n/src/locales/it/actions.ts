import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Cosa ha fatto {{name}}",
  openNote_one: "Nell’ultimo giorno",
  openNote_many: "Negli ultimi {{count}} di giorni",
  openNote_other: "Negli ultimi {{count}} giorni",
  title: "Cosa ha fatto {{name}}",
  intro_one:
    "Ogni strumento usato da {{name}} e quando, dal più recente. Novogent conserva solo un breve riassunto, per {{count}} giorno.",
  intro_many:
    "Ogni strumento usato da {{name}} e quando, dal più recente. Novogent conserva solo un breve riassunto, per {{count}} di giorni.",
  intro_other:
    "Ogni strumento usato da {{name}} e quando, dal più recente. Novogent conserva solo un breve riassunto, per {{count}} giorni.",
  empty_one: "{{name}} non ha usato strumenti nell’ultimo giorno.",
  empty_many: "{{name}} non ha usato strumenti negli ultimi {{count}} di giorni.",
  empty_other: "{{name}} non ha usato strumenti negli ultimi {{count}} giorni.",
  loadFailed: "Al momento non si può vedere cosa ha fatto {{name}}.",
  error: "Non riuscito",
  blocked: "Bloccato prima dell’esecuzione",
  private: "Nella conversazione di un’altra persona",
  earlier: "Mostra precedenti",
};
