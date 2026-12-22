import type { Translated } from "../../translation";

export const views: Translated = {
  title: "ビュー",
  intro:
    "同じ種類の結果をいつも同じ形で見せるために、ボットが登録したページです。返信にはデータだけが保存されるので、あとでビューが変わっても、書かれたときの見た目のまま残ります。",
  rowDetail: "繰り返し届く結果をボットがどう見せるか",
  count_other: "{{count}}個のビュー",
  empty:
    "まだビューはありません。「広告の結果はいつもキャンペーン別に見せて」のようにボットに頼むと、ここにビューが登録されます。",
  loadError: "ビューを読み込めませんでした。",
  sample: "サンプルデータでの表示",
  name: "返信での名前",
  fields: "読み取るデータ",
  by: "登録: {{name}}",
  changed: "変更日: {{when}}",
  someone: "誰か",
  remove: "削除",
  removed: "{{view}}を削除しました。このビューを使った過去の返信はそのまま残ります。",
  removeFailed: "ビューを削除できませんでした。",
  recentChanges: "ビューの最近の変更",
  ready: {
    title: "すぐに使えるビュー",
    note: "追加すると、どのボットもそのビューで結果を見せられます。",
    add: "追加",
    added: "{{view}}を追加しました。すべてのボットが使えます。",
    addFailed: "{{view}}を追加できませんでした。もう一度お試しください。",
  },
};
