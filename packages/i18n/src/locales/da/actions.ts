import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Det har {{name}} lavet",
  openNote_one: "Det seneste døgn",
  openNote_other: "De seneste {{count}} dage",
  title: "Det har {{name}} lavet",
  intro_one:
    "De værktøjer, {{name}} har brugt, og hvornår, med det nyeste øverst. Novogent gemmer kun et kort resumé i {{count}} dag.",
  intro_other:
    "De værktøjer, {{name}} har brugt, og hvornår, med det nyeste øverst. Novogent gemmer kun et kort resumé i {{count}} dage.",
  empty_one: "{{name}} har ikke brugt nogen værktøjer det seneste døgn.",
  empty_other: "{{name}} har ikke brugt nogen værktøjer de seneste {{count}} dage.",
  loadFailed: "Det, {{name}} har lavet, kan ikke hentes lige nu.",
  error: "Mislykkedes",
  blocked: "Stoppet, før det kørte",
  private: "I en andens samtale",
  earlier: "Vis tidligere",
};
