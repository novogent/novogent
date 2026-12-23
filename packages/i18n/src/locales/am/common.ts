import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "እንደገና ሞክር",
  loadFailed: "የዚህ ገጽ አንድ ክፍል አልተጫነም።",
  loading: "በመጫን ላይ…",
  refreshing: "ገጹን እንደገና በመጫን ላይ…",
  back: "ተመለስ",
  close: "ዝጋ",
  fullScreen: "ሙሉ ማያ ገጽ",
  search: "ፈልግ",
  noMatch: "ከ«{{query}}» ጋር የሚዛመድ ነገር የለም",
  serverDays: "እዚህ ያሉት ቀኖች የሰርቨሩን ሰዓት ይከተላሉ ({{zone}})።",
  colour: {
    system: "የቀለም መምረጫውን ክፈት",
    label: "ብጁ ቀለም፣ በhex ወይም በrgb",
    placeholder: "ብጁ፣ ለምሳሌ #0ea5e9",
    invalid: "ቀለሙን እንደ #0ea5e9 ወይም rgb(14, 165, 233) አድርገው ይጻፉ።",
  },
  time: {
    hour: "ሰዓት",
    minute: "ደቂቃ",
    half: "ጠዋት ወይም ከሰዓት",
  },
  date: {
    previousMonth: "ያለፈው ወር",
    nextMonth: "ቀጣዩ ወር",
  },
};
