import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "{{name}} 做了什么",
  openNote_other: "最近 {{count}} 天",
  title: "{{name}} 做了什么",
  intro:
    "{{name}} 用过的每个工具和使用时间，最新的在最上面。Novogent 只保留简短摘要，保存 {{count}} 天。",
  empty_other: "{{name}} 最近 {{count}} 天没有使用工具。",
  loadFailed: "暂时无法加载 {{name}} 的操作记录。",
  error: "失败",
  blocked: "运行前已停止",
  private: "在其他人的对话中",
  earlier: "显示更早的记录",
};
