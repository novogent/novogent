import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "إعادة المحاولة",
  loadFailed: "تعذّر تحميل جزء من هذه الصفحة.",
  loading: "جارٍ التحميل…",
  refreshing: "جارٍ إعادة تحميل الصفحة…",
  back: "رجوع",
  close: "إغلاق",
  fullScreen: "ملء الشاشة",
  search: "بحث",
  noMatch: "لا توجد نتائج مطابقة لـ «{{query}}»",
  serverDays: "تُحسب الأيام هنا بتوقيت الخادم ({{zone}}).",
  colour: {
    system: "فتح منتقي الألوان",
    label: "لون مخصص بصيغة hex أو rgb",
    placeholder: "لون مخصص، مثل #0ea5e9",
    invalid: "اكتب لونًا مثل #0ea5e9 أو rgb(14, 165, 233).",
  },
  time: {
    hour: "الساعة",
    minute: "الدقيقة",
    half: "ص أو م",
  },
  date: {
    previousMonth: "الشهر السابق",
    nextMonth: "الشهر التالي",
  },
};
