import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "{{name}}がしたこと",
  openNote_other: "過去{{count}}日間",
  title: "{{name}}がしたこと",
  intro:
    "{{name}}がいつどのツールを使ったかを新しい順に表示します。Novogentに残るのは短い要約だけで、保存期間は{{count}}日間です。",
  empty_other: "{{name}}は過去{{count}}日間、ツールを使っていません。",
  loadFailed: "現在、{{name}}がしたことを読み込めません。",
  error: "失敗",
  blocked: "実行前に停止",
  private: "ほかの人との会話",
  earlier: "以前の記録を表示",
};
