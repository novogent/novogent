import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Mida {{name}} tegi",
  openNote_one: "Viimane päev",
  openNote_other: "Viimased {{count}} päeva",
  title: "Mida {{name}} tegi",
  intro:
    "Siin on kirjas, milliseid tööriistu {{name}} kasutas ja millal, uuemad eespool. Novogent hoiab {{count}} päeva alles ainult lühikest kokkuvõtet.",
  empty_one: "{{name}} pole viimase päeva jooksul ühtegi tööriista kasutanud.",
  empty_other: "{{name}} pole viimase {{count}} päeva jooksul ühtegi tööriista kasutanud.",
  loadFailed: "Boti {{name}} tegevusi ei saa praegu laadida.",
  error: "Ebaõnnestus",
  blocked: "Peatati enne käivitumist",
  private: "Kellegi teise vestluses",
  earlier: "Näita varasemaid",
};
