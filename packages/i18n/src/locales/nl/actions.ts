import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Wat {{name}} heeft gedaan",
  openNote_one: "De afgelopen dag",
  openNote_other: "De afgelopen {{count}} dagen",
  title: "Wat {{name}} heeft gedaan",
  intro_one:
    "Welke tools {{name}} heeft gebruikt en wanneer, met de nieuwste bovenaan. Novogent bewaart alleen een korte samenvatting, {{count}} dag lang.",
  intro_other:
    "Welke tools {{name}} heeft gebruikt en wanneer, met de nieuwste bovenaan. Novogent bewaart alleen een korte samenvatting, {{count}} dagen lang.",
  empty_one: "{{name}} heeft de afgelopen dag geen tools gebruikt.",
  empty_other: "{{name}} heeft de afgelopen {{count}} dagen geen tools gebruikt.",
  loadFailed: "Het lukt nu niet om te laden wat {{name}} heeft gedaan.",
  error: "Mislukt",
  blocked: "Tegengehouden vóór de uitvoering",
  private: "In een gesprek van iemand anders",
  earlier: "Eerdere tonen",
};
