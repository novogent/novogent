import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "ما فعله {{name}}",
  openNote_zero: "اليوم",
  openNote_one: "آخر يوم",
  openNote_two: "آخر يومين",
  openNote_few: "آخر {{count}} أيام",
  openNote_many: "آخر {{count}} يومًا",
  openNote_other: "آخر {{count}} يوم",
  title: "ما فعله {{name}}",
  intro:
    "كل أداة استخدمها البوت {{name}} ووقت استخدامها، والأحدث أولًا. يحتفظ Novogent بملخص قصير فقط، لمدة {{count}} أيام.",
  empty_zero: "لم يستخدم البوت {{name}} أي أداة اليوم.",
  empty_one: "لم يستخدم البوت {{name}} أي أداة في آخر يوم.",
  empty_two: "لم يستخدم البوت {{name}} أي أداة في آخر يومين.",
  empty_few: "لم يستخدم البوت {{name}} أي أداة في آخر {{count}} أيام.",
  empty_many: "لم يستخدم البوت {{name}} أي أداة في آخر {{count}} يومًا.",
  empty_other: "لم يستخدم البوت {{name}} أي أداة في آخر {{count}} يوم.",
  loadFailed: "يتعذّر تحميل نشاط {{name}} حاليًا.",
  error: "فشل",
  blocked: "أُوقف قبل التنفيذ",
  private: "في محادثة شخص آخر",
  earlier: "عرض الأقدم",
};
