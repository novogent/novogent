import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "再試行",
  loadFailed: "このページの一部を読み込めませんでした。",
  loading: "読み込み中…",
  refreshing: "ページを再読み込み中…",
  back: "戻る",
  close: "閉じる",
  fullScreen: "全画面表示",
  search: "検索",
  noMatch: "「{{query}}」に一致するものはありません",
  serverDays: "ここでの日付は、サーバーのタイムゾーン（{{zone}}）に基づいています。",
  colour: {
    system: "カラーピッカーを開く",
    label: "カスタムカラー（hexまたはrgb）",
    placeholder: "カスタム（例: #0ea5e9）",
    invalid: "#0ea5e9やrgb(14, 165, 233)のような形式で入力してください。",
  },
  time: {
    hour: "時",
    minute: "分",
    half: "午前または午後",
  },
  date: {
    previousMonth: "前の月",
    nextMonth: "次の月",
  },
};
