import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Опитай отново",
  loadFailed: "Част от страницата не се зареди.",
  loading: "Зареждане…",
  refreshing: "Страницата се презарежда…",
  back: "Назад",
  close: "Затвори",
  fullScreen: "На цял екран",
  search: "Търсене",
  noMatch: "Няма резултати за „{{query}}“",
  serverDays: "Дните тук са по времето на сървъра ({{zone}}).",
  colour: {
    system: "Отвори избора на цвят",
    label: "Собствен цвят, като hex или rgb",
    placeholder: "Собствен, например #0ea5e9",
    invalid: "Въведете цвят като #0ea5e9 или rgb(14, 165, 233).",
  },
  time: {
    hour: "Час",
    minute: "Минути",
    half: "AM или PM",
  },
  date: {
    previousMonth: "Предишен месец",
    nextMonth: "Следващ месец",
  },
};
