import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "重试",
  loadFailed: "页面的部分内容加载失败。",
  loading: "加载中…",
  refreshing: "正在重新加载页面…",
  back: "返回",
  close: "关闭",
  fullScreen: "全屏",
  search: "搜索",
  noMatch: "没有找到与“{{query}}”匹配的内容",
  serverDays: "这里的日期以服务器时间为准（{{zone}}）。",
  colour: {
    system: "打开取色器",
    label: "自定义颜色，hex 或 rgb 格式",
    placeholder: "自定义，例如 #0ea5e9",
    invalid: "请按 #0ea5e9 或 rgb(14, 165, 233) 的格式填写颜色。",
  },
  time: {
    hour: "小时",
    minute: "分钟",
    half: "上午或下午",
  },
  date: {
    previousMonth: "上个月",
    nextMonth: "下个月",
  },
};
