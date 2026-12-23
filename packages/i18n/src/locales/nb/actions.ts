import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Dette har {{name}} gjort",
  openNote_one: "Det siste døgnet",
  openNote_other: "De siste {{count}} dagene",
  title: "Dette har {{name}} gjort",
  intro_one:
    "Hvert verktøy {{name}} har brukt, og når, med det nyeste først. Novogent tar bare vare på et kort sammendrag, i {{count}} dag.",
  intro_other:
    "Hvert verktøy {{name}} har brukt, og når, med det nyeste først. Novogent tar bare vare på et kort sammendrag, i {{count}} dager.",
  empty_one: "{{name}} har ikke brukt noen verktøy det siste døgnet.",
  empty_other: "{{name}} har ikke brukt noen verktøy de siste {{count}} dagene.",
  loadFailed: "Loggen for {{name}} kan ikke lastes inn akkurat nå.",
  error: "Mislyktes",
  blocked: "Stoppet før det ble kjørt",
  private: "I samtalen til noen andre",
  earlier: "Vis tidligere",
};
