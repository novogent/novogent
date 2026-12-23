import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "ניסיון נוסף",
  loadFailed: "חלק מהדף לא נטען.",
  loading: "טוען…",
  refreshing: "טוען את הדף מחדש…",
  back: "חזרה",
  close: "סגירה",
  fullScreen: "מסך מלא",
  search: "חיפוש",
  noMatch: "לא נמצאו תוצאות עבור ״{{query}}״",
  serverDays: "הימים כאן נספרים לפי שעון השרת ({{zone}}).",
  colour: {
    system: "פתיחת בוחר הצבעים",
    label: "צבע מותאם אישית, כ-hex או rgb",
    placeholder: "צבע אחר, למשל #0ea5e9",
    invalid: "כתבו צבע כמו #0ea5e9 או rgb(14, 165, 233).",
  },
  time: {
    hour: "שעה",
    minute: "דקה",
    half: "לפנה״צ או אחה״צ",
  },
  date: {
    previousMonth: "החודש הקודם",
    nextMonth: "החודש הבא",
  },
};
