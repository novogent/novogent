import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Mitä {{name}} on tehnyt",
  openNote_one: "Viimeisin vuorokausi",
  openNote_other: "Viimeiset {{count}} päivää",
  title: "Mitä {{name}} on tehnyt",
  intro_one:
    "Työkalut, joita {{name}} on käyttänyt, ja käyttöajat, uusin ensin. Novogent säilyttää vain lyhyen yhteenvedon yhden päivän ajan.",
  intro_other:
    "Työkalut, joita {{name}} on käyttänyt, ja käyttöajat, uusin ensin. Novogent säilyttää vain lyhyen yhteenvedon {{count}} päivän ajan.",
  empty_one: "{{name}} ei ole käyttänyt työkaluja viimeisen vuorokauden aikana.",
  empty_other: "{{name}} ei ole käyttänyt työkaluja viimeisten {{count}} päivän aikana.",
  loadFailed: "{{name}}-botin tekemisiä ei voi ladata juuri nyt.",
  error: "Epäonnistui",
  blocked: "Pysäytettiin ennen suoritusta",
  private: "Jonkun muun keskustelussa",
  earlier: "Näytä aiemmat",
};
