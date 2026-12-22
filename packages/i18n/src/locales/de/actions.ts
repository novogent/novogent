import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Was {{name}} getan hat",
  openNote_one: "Der letzte Tag",
  openNote_other: "Die letzten {{count}} Tage",
  title: "Was {{name}} getan hat",
  intro_one:
    "Welche Tools {{name}} wann verwendet hat, die neuesten zuerst. Novogent speichert nur eine kurze Zusammenfassung, einen Tag lang.",
  intro_other:
    "Welche Tools {{name}} wann verwendet hat, die neuesten zuerst. Novogent speichert nur eine kurze Zusammenfassung, {{count}} Tage lang.",
  empty_one: "{{name}} hat am letzten Tag keine Tools verwendet.",
  empty_other: "{{name}} hat in den letzten {{count}} Tagen keine Tools verwendet.",
  loadFailed: "Was {{name}} getan hat, kann gerade nicht geladen werden.",
  error: "Fehlgeschlagen",
  blocked: "Vor der Ausführung gestoppt",
  private: "In der Unterhaltung einer anderen Person",
  earlier: "Ältere anzeigen",
};
