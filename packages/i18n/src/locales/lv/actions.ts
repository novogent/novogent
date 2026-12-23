import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Ko darīja {{name}}",
  openNote_zero: "Pēdējās {{count}} dienas",
  openNote_one: "Pēdējā {{count}} diena",
  openNote_other: "Pēdējās {{count}} dienas",
  title: "Ko darīja {{name}}",
  intro_zero:
    "Kādus rīkus un kad izmantoja {{name}}, jaunākie augšā. Novogent saglabā tikai īsu kopsavilkumu un pēc {{count}} dienām to izdzēš.",
  intro_one:
    "Kādus rīkus un kad izmantoja {{name}}, jaunākie augšā. Novogent saglabā tikai īsu kopsavilkumu un pēc {{count}} dienas to izdzēš.",
  intro_other:
    "Kādus rīkus un kad izmantoja {{name}}, jaunākie augšā. Novogent saglabā tikai īsu kopsavilkumu un pēc {{count}} dienām to izdzēš.",
  empty_zero: "{{name}} pēdējo {{count}} dienu laikā neizmantoja nevienu rīku.",
  empty_one: "{{name}} pēdējās {{count}} dienas laikā neizmantoja nevienu rīku.",
  empty_other: "{{name}} pēdējo {{count}} dienu laikā neizmantoja nevienu rīku.",
  loadFailed: "Pašlaik nevar ielādēt Bota {{name}} darbības.",
  error: "Neizdevās",
  blocked: "Apturēts pirms izpildes",
  private: "Sarunā ar kādu citu",
  earlier: "Rādīt vecākas",
};
