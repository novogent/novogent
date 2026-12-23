import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Ką veikė {{name}}",
  openNote_one: "Per pastarąją {{count}} dieną",
  openNote_few: "Per pastarąsias {{count}} dienas",
  openNote_many: "Per pastarąsias {{count}} dienos",
  openNote_other: "Per pastarąsias {{count}} dienų",
  title: "Ką veikė {{name}}",
  intro_one:
    "Kokius įrankius ir kada naudojo {{name}}, naujausi viršuje. „Novogent“ saugo tik trumpą santrauką ir tik {{count}} dieną.",
  intro_few:
    "Kokius įrankius ir kada naudojo {{name}}, naujausi viršuje. „Novogent“ saugo tik trumpą santrauką ir tik {{count}} dienas.",
  intro_many:
    "Kokius įrankius ir kada naudojo {{name}}, naujausi viršuje. „Novogent“ saugo tik trumpą santrauką ir tik {{count}} dienos.",
  intro_other:
    "Kokius įrankius ir kada naudojo {{name}}, naujausi viršuje. „Novogent“ saugo tik trumpą santrauką ir tik {{count}} dienų.",
  empty_one: "Per pastarąją {{count}} dieną {{name}} įrankių nenaudojo.",
  empty_few: "Per pastarąsias {{count}} dienas {{name}} įrankių nenaudojo.",
  empty_many: "Per pastarąsias {{count}} dienos {{name}} įrankių nenaudojo.",
  empty_other: "Per pastarąsias {{count}} dienų {{name}} įrankių nenaudojo.",
  loadFailed: "Šiuo metu nepavyksta įkelti Boto {{name}} veiksmų.",
  error: "Nepavyko",
  blocked: "Sustabdyta prieš paleidžiant",
  private: "Kito žmogaus pokalbyje",
  earlier: "Rodyti ankstesnius",
};
