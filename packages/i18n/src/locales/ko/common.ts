import type { Translated } from "../../translation";

export const common: Translated = {
  retry: "다시 시도",
  loadFailed: "페이지 일부를 불러오지 못했어요.",
  loading: "불러오는 중…",
  refreshing: "페이지 새로고침 중…",
  back: "뒤로",
  close: "닫기",
  fullScreen: "전체 화면",
  search: "검색",
  noMatch: "“{{query}}” 검색 결과가 없어요",
  serverDays: "날짜는 서버 시간 기준이에요({{zone}}).",
  colour: {
    system: "색상 선택기 열기",
    label: "직접 지정한 색상, hex 또는 rgb",
    placeholder: "직접 입력, 예: #0ea5e9",
    invalid: "#0ea5e9 또는 rgb(14, 165, 233) 형식으로 입력하세요.",
  },
  time: {
    hour: "시",
    minute: "분",
    half: "오전 또는 오후",
  },
  date: {
    previousMonth: "이전 달",
    nextMonth: "다음 달",
  },
};
