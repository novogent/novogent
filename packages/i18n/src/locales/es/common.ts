import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Reintentar",
  loadFailed: "Una parte de esta página no se cargó.",
  loading: "Cargando…",
  refreshing: "Cargando la página de nuevo…",
  back: "Atrás",
  close: "Cerrar",
  fullScreen: "Pantalla completa",
  search: "Buscar",
  noMatch: "Nada coincide con “{{query}}”",
  serverDays: "Aquí los días siguen el reloj del servidor ({{zone}}).",
  colour: {
    system: "Abrir el selector de color",
    label: "Color personalizado, en hex o rgb",
    placeholder: "Otro, como #0ea5e9",
    invalid: "Escribe un color como #0ea5e9 o rgb(14, 165, 233).",
  },
  time: {
    hour: "Hora",
    minute: "Minuto",
    half: "a. m. o p. m.",
  },
  date: {
    previousMonth: "Mes anterior",
    nextMonth: "Mes siguiente",
  },
};
