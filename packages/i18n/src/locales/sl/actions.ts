import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Dejavnost Bota {{name}}",
  openNote_one: "Zadnji dan",
  openNote_two: "Zadnja {{count}} dneva",
  openNote_few: "Zadnje {{count}} dni",
  openNote_other: "Zadnjih {{count}} dni",
  title: "Dejavnost Bota {{name}}",
  intro_one:
    "Katera orodja uporablja {{name}} in kdaj, najnovejše najprej. Novogent shrani samo kratek povzetek in ga hrani {{count}} dan.",
  intro_two:
    "Katera orodja uporablja {{name}} in kdaj, najnovejše najprej. Novogent shrani samo kratek povzetek in ga hrani {{count}} dneva.",
  intro_few:
    "Katera orodja uporablja {{name}} in kdaj, najnovejše najprej. Novogent shrani samo kratek povzetek in ga hrani {{count}} dni.",
  intro_other:
    "Katera orodja uporablja {{name}} in kdaj, najnovejše najprej. Novogent shrani samo kratek povzetek in ga hrani {{count}} dni.",
  empty_one: "Bot {{name}} zadnji dan ni uporabil nobenega orodja.",
  empty_two: "Bot {{name}} zadnja {{count}} dneva ni uporabil nobenega orodja.",
  empty_few: "Bot {{name}} zadnje {{count}} dni ni uporabil nobenega orodja.",
  empty_other: "Bot {{name}} zadnjih {{count}} dni ni uporabil nobenega orodja.",
  loadFailed: "Dejavnosti Bota {{name}} trenutno ni mogoče naložiti.",
  error: "Ni uspelo",
  blocked: "Ustavljeno pred izvedbo",
  private: "V pogovoru z drugo osebo",
  earlier: "Pokaži starejše",
};
