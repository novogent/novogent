import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Det här har {{name}} gjort",
  openNote_one: "Det senaste dygnet",
  openNote_other: "De senaste {{count}} dagarna",
  title: "Det här har {{name}} gjort",
  intro_one:
    "Alla verktyg som {{name}} har använt och när, med det senaste överst. Novogent sparar bara en kort sammanfattning, i en dag.",
  intro_other:
    "Alla verktyg som {{name}} har använt och när, med det senaste överst. Novogent sparar bara en kort sammanfattning, i {{count}} dagar.",
  empty_one: "{{name}} har inte använt några verktyg det senaste dygnet.",
  empty_other: "{{name}} har inte använt några verktyg de senaste {{count}} dagarna.",
  loadFailed: "Det går inte att visa vad {{name}} har gjort just nu.",
  error: "Misslyckades",
  blocked: "Stoppades innan det kördes",
  private: "I någon annans konversation",
  earlier: "Visa tidigare",
};
