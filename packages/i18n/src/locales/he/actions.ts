import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "הפעולות של {{name}}",
  openNote_one: "ביום האחרון",
  openNote_two: "ביומיים האחרונים",
  openNote_other: "ב-{{count}} הימים האחרונים",
  title: "הפעולות של {{name}}",
  intro_one:
    "כל כלי שהבוט {{name}} השתמש בו ומתי, מהחדש לישן. Novogent שומר רק תקציר קצר, למשך יום אחד.",
  intro_two:
    "כל כלי שהבוט {{name}} השתמש בו ומתי, מהחדש לישן. Novogent שומר רק תקציר קצר, למשך יומיים.",
  intro_other:
    "כל כלי שהבוט {{name}} השתמש בו ומתי, מהחדש לישן. Novogent שומר רק תקציר קצר, למשך {{count}} ימים.",
  empty_one: "הבוט {{name}} לא השתמש בכלים ביום האחרון.",
  empty_two: "הבוט {{name}} לא השתמש בכלים ביומיים האחרונים.",
  empty_other: "הבוט {{name}} לא השתמש בכלים ב-{{count}} הימים האחרונים.",
  loadFailed: "אי אפשר לטעון את הפעולות של {{name}} כרגע.",
  error: "נכשלה",
  blocked: "נעצרה לפני הביצוע",
  private: "בצ׳אט של מישהו אחר",
  earlier: "הצגת פעולות קודמות",
};
