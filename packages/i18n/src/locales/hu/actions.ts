import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Amit {{name}} csinált",
  openNote_one: "Az elmúlt nap",
  openNote_other: "Az elmúlt {{count}} nap",
  title: "Amit {{name}} csinált",
  intro:
    "Melyik eszközt mikor használta {{name}}, a legújabbal kezdve. A Novogent csak rövid összefoglalót őriz meg, {{count}} napig.",
  empty_one: "{{name}} az elmúlt napban nem használt eszközt.",
  empty_other: "{{name}} az elmúlt {{count}} napban nem használt eszközt.",
  loadFailed: "{{name}} tevékenysége most nem tölthető be.",
  error: "Sikertelen",
  blocked: "Még indulás előtt leállítva",
  private: "Valaki más beszélgetésében",
  earlier: "Korábbiak megjelenítése",
};
