import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Повторить",
  loadFailed: "Часть страницы не загрузилась.",
  loading: "Загрузка…",
  refreshing: "Страница загружается заново…",
  back: "Назад",
  close: "Закрыть",
  fullScreen: "На весь экран",
  search: "Поиск",
  noMatch: "По запросу «{{query}}» ничего не найдено",
  serverDays: "Дни здесь считаются по часам сервера ({{zone}}).",
  colour: {
    system: "Открыть палитру",
    label: "Свой цвет в формате hex или rgb",
    placeholder: "Свой, например #0ea5e9",
    invalid: "Укажите цвет в виде #0ea5e9 или rgb(14, 165, 233).",
  },
  time: {
    hour: "Часы",
    minute: "Минуты",
    half: "До или после полудня",
  },
  date: {
    previousMonth: "Предыдущий месяц",
    nextMonth: "Следующий месяц",
  },
};
