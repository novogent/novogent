import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Спробувати ще раз",
  loadFailed: "Частина сторінки не завантажилася.",
  loading: "Завантаження…",
  refreshing: "Сторінка завантажується знову…",
  back: "Назад",
  close: "Закрити",
  fullScreen: "На весь екран",
  search: "Пошук",
  noMatch: "За запитом «{{query}}» нічого не знайдено",
  serverDays: "Дні тут рахуються за годинником сервера ({{zone}}).",
  colour: {
    system: "Відкрити палітру кольорів",
    label: "Власний колір у форматі hex або rgb",
    placeholder: "Власний, як-от #0ea5e9",
    invalid: "Введіть колір у форматі #0ea5e9 або rgb(14, 165, 233).",
  },
  time: {
    hour: "Година",
    minute: "Хвилина",
    half: "До чи після полудня",
  },
  date: {
    previousMonth: "Попередній місяць",
    nextMonth: "Наступний місяць",
  },
};
