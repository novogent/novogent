import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "Паўтарыць",
  loadFailed: "Частка старонкі не загрузілася.",
  loading: "Загрузка…",
  refreshing: "Абнаўленне старонкі…",
  back: "Назад",
  close: "Закрыць",
  fullScreen: "На ўвесь экран",
  search: "Пошук",
  noMatch: "Па запыце «{{query}}» нічога не знойдзена",
  serverDays: "Дні тут лічацца паводле часу сервера ({{zone}}).",
  colour: {
    system: "Адкрыць выбар колеру",
    label: "Свой колер, у фармаце hex або rgb",
    placeholder: "Свой, напрыклад #0ea5e9",
    invalid: "Увядзіце колер у выглядзе #0ea5e9 або rgb(14, 165, 233).",
  },
  time: {
    hour: "Гадзіна",
    minute: "Хвіліна",
    half: "Да або пасля паўдня",
  },
  date: {
    previousMonth: "Папярэдні месяц",
    nextMonth: "Наступны месяц",
  },
};
