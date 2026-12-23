import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Nézetek",
  intro:
    "Oldalak, amelyeket a Botjaid azért rögzítettek, hogy egy adott eredményt mindig ugyanúgy mutassanak. A válasz csak a saját adatait őrzi, ezért akkor is olyan marad, amilyennek készült, ha a nézete később megváltozik.",
  rowDetail: "Hogyan mutatják a Botok a visszatérő eredményeket",
  count_one: "{{count}} nézet",
  count_other: "{{count}} nézet",
  empty:
    "Még nincs nézet. Kérj meg egy Botot, hogy egy eredményt mindig ugyanúgy mutasson, például a hirdetési eredményeket kampányonként, és itt rögzíti hozzá a nézetet.",
  loadError: "A nézetek nem tölthetők be.",
  sample: "Mintaadatokkal",
  name: "Neve a válaszokban",
  fields: "Adatok, amelyeket olvas",
  by: "Rögzítette: {{name}}",
  changed: "Módosítva: {{when}}",
  someone: "valaki",
  remove: "Eltávolítás",
  removed: "Eltávolítva: {{view}}. A vele készült válaszok megtartják.",
  removeFailed: "Nem sikerült eltávolítani a nézetet.",
  recentChanges: "Nézetek legutóbbi módosításai",
  ready: {
    title: "Előre elkészített nézetek",
    note: "Adj hozzá egyet, és minden Bot megjelenítheti vele az eredményeit.",
    add: "Hozzáadás",
    added: "Hozzáadva: {{view}}. Már minden Bot használhatja.",
    addFailed: "Nem sikerült hozzáadni: {{view}}. Próbáld újra.",
  },
};
