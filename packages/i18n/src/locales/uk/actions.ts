import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "Дії Бота {{name}}",
  openNote_one: "За {{count}} день",
  openNote_few: "За {{count}} дні",
  openNote_many: "За {{count}} днів",
  openNote_other: "За {{count}} дня",
  title: "Дії Бота {{name}}",
  intro_one:
    "Які інструменти використовував Бот {{name}} і коли, від найновіших. Novogent зберігає лише короткий опис протягом {{count}} дня.",
  intro_few:
    "Які інструменти використовував Бот {{name}} і коли, від найновіших. Novogent зберігає лише короткий опис протягом {{count}} днів.",
  intro_many:
    "Які інструменти використовував Бот {{name}} і коли, від найновіших. Novogent зберігає лише короткий опис протягом {{count}} днів.",
  intro_other:
    "Які інструменти використовував Бот {{name}} і коли, від найновіших. Novogent зберігає лише короткий опис протягом {{count}} дня.",
  empty_one: "За {{count}} день Бот {{name}} не використовував інструментів.",
  empty_few: "За {{count}} дні Бот {{name}} не використовував інструментів.",
  empty_many: "За {{count}} днів Бот {{name}} не використовував інструментів.",
  empty_other: "За {{count}} дня Бот {{name}} не використовував інструментів.",
  loadFailed: "Зараз не вдається завантажити дії Бота {{name}}.",
  error: "Не вдалося",
  blocked: "Зупинено до запуску",
  private: "У розмові з іншою людиною",
  earlier: "Показати давніші",
};
