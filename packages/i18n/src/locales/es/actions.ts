import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Qué hizo {{name}}",
  openNote_one: "El último día",
  openNote_many: "Los últimos {{count}} de días",
  openNote_other: "Los últimos {{count}} días",
  title: "Qué hizo {{name}}",
  intro:
    "Las herramientas que usó {{name}} y cuándo, de la más reciente a la más antigua. Novogent solo guarda un resumen breve durante {{count}} días.",
  empty_one: "{{name}} no usó ninguna herramienta en el último día.",
  empty_many: "{{name}} no usó ninguna herramienta en los últimos {{count}} de días.",
  empty_other: "{{name}} no usó ninguna herramienta en los últimos {{count}} días.",
  loadFailed: "Ahora no se puede cargar lo que hizo {{name}}.",
  error: "Falló",
  blocked: "Se detuvo antes de ejecutarse",
  private: "En la conversación de otra persona",
  earlier: "Mostrar anteriores",
};
