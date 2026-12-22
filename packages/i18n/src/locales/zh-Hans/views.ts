import type { Translated } from "../../translation";

export const views: Translated = {
  title: "视图",
  intro:
    "Bot 添加的页面，让同一类结果每次都以相同的样式显示。回复只保存数据，所以即使视图后来有更改，旧回复看起来也和当初一样。",
  rowDetail: "Bot 如何显示经常出现的结果",
  count_other: "{{count}} 个视图",
  empty:
    "还没有视图。让 Bot 把某类结果固定用一种样式显示，例如按广告系列查看投放效果，它就会在这里添加视图。",
  loadError: "视图加载失败。",
  sample: "使用示例数据",
  name: "回复中的名称",
  fields: "读取的数据",
  by: "由 {{name}} 添加",
  changed: "上次更改：{{when}}",
  someone: "有人",
  remove: "移除",
  removed: "已移除视图“{{view}}”。用它显示过的回复不受影响。",
  removeFailed: "视图移除失败。",
  recentChanges: "视图的最近更改",
  ready: {
    title: "现成的视图",
    note: "添加后，所有 Bot 都可以用它来显示结果。",
    add: "添加",
    added: "已添加视图“{{view}}”，所有 Bot 现在都可以使用。",
    addFailed: "视图“{{view}}”添加失败，请重试。",
  },
};
