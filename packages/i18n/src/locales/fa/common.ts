import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "تلاش دوباره",
  loadFailed: "بخشی از این صفحه بارگذاری نشد.",
  loading: "در حال بارگذاری…",
  refreshing: "در حال بارگذاری دوبارهٔ صفحه…",
  back: "بازگشت",
  close: "بستن",
  fullScreen: "تمام‌صفحه",
  search: "جستجو",
  noMatch: "نتیجه‌ای برای «{{query}}» پیدا نشد",
  serverDays: "روزها در این صفحه بر اساس ساعت سرور است ({{zone}}).",
  colour: {
    system: "باز کردن انتخابگر رنگ",
    label: "رنگ دلخواه، به‌صورت hex یا rgb",
    placeholder: "دلخواه، مثل #0ea5e9",
    invalid: "رنگ را مثل #0ea5e9 یا rgb(14, 165, 233) بنویسید.",
  },
  time: {
    hour: "ساعت",
    minute: "دقیقه",
    half: "ق.ظ. یا ب.ظ.",
  },
  date: {
    previousMonth: "ماه قبل",
    nextMonth: "ماه بعد",
  },
};
