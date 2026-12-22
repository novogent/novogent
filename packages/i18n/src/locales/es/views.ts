import type { Translated } from "../../translation";

export const views: Translated = {
  title: "Vistas",
  intro:
    "Páginas que tus Bots registraron para mostrar un tipo de resultado siempre de la misma forma. Cada respuesta guarda solo sus datos, así que se sigue viendo como cuando se escribió, aunque su vista cambie después.",
  rowDetail: "Cómo muestran los Bots los resultados que se repiten",
  count_one: "{{count}} vista",
  count_many: "{{count}} de vistas",
  count_other: "{{count}} vistas",
  empty:
    "Aún no hay vistas. Pídele a un Bot que muestre siempre un resultado de cierta forma, como los resultados de anuncios por campaña, y registrará la vista aquí.",
  loadError: "No se pudieron cargar las vistas.",
  sample: "Con sus datos de ejemplo",
  name: "Nombre en las respuestas",
  fields: "Datos que lee",
  by: "Vista registrada por {{name}}",
  changed: "Último cambio: {{when}}",
  someone: "alguien",
  remove: "Quitar",
  removed: "Se quitó {{view}}. Las respuestas que ya la usan la conservan.",
  removeFailed: "No se pudo quitar la vista.",
  recentChanges: "Cambios recientes en las vistas",
  ready: {
    title: "Vistas predefinidas",
    note: "Agrega una y todos los Bots podrán mostrar sus resultados con ella.",
    add: "Agregar",
    added: "Se agregó {{view}}. Ya la pueden usar todos los Bots.",
    addFailed: "No se pudo agregar {{view}}. Inténtalo de nuevo.",
  },
};
