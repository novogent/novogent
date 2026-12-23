import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "فعالیت‌های {{name}}",
  openNote_one: "۲۴ ساعت گذشته",
  openNote_other: "{{count}} روز گذشته",
  title: "فعالیت‌های {{name}}",
  intro:
    "هر ابزاری که {{name}} به کار برده و زمانش، از جدید به قدیم. Novogent فقط خلاصهٔ کوتاهی را تا {{count}} روز نگه می‌دارد.",
  empty_one: "{{name}} در ۲۴ ساعت گذشته از ابزاری استفاده نکرده است.",
  empty_other: "{{name}} در {{count}} روز گذشته از ابزاری استفاده نکرده است.",
  loadFailed: "فعالیت‌های {{name}} فعلاً بارگذاری نشد.",
  error: "ناموفق",
  blocked: "پیش از اجرا متوقف شد",
  private: "در گفتگوی فردی دیگر",
  earlier: "نمایش قدیمی‌ترها",
};
