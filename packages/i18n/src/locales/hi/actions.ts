import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "{{name}} ने क्या-क्या किया",
  openNote_one: "पिछले {{count}} दिन",
  openNote_other: "पिछले {{count}} दिन",
  title: "{{name}} ने क्या-क्या किया",
  intro:
    "{{name}} ने कौन-सा टूल कब इस्तेमाल किया, सबसे नया सबसे ऊपर। Novogent इसका सिर्फ़ छोटा सारांश {{count}} दिन तक रखता है।",
  empty_one: "{{name}} ने पिछले {{count}} दिन में कोई टूल इस्तेमाल नहीं किया।",
  empty_other: "{{name}} ने पिछले {{count}} दिनों में कोई टूल इस्तेमाल नहीं किया।",
  loadFailed: "{{name}} ने क्या-क्या किया, यह अभी लोड नहीं हो पा रहा है।",
  error: "पूरा नहीं हुआ",
  blocked: "चलने से पहले ही रोका गया",
  private: "किसी और की बातचीत में",
  earlier: "इससे पुराने दिखाएँ",
};
