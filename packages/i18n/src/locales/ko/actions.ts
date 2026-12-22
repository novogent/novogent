import type { Translated } from "../../translation";

export const actions: Translated = {
  open: "{{name}}의 활동",
  openNote_other: "최근 {{count}}일",
  title: "{{name}}의 활동",
  intro:
    "{{name}} 봇이 언제 어떤 도구를 썼는지 최신순으로 보여 줘요. Novogent는 짧은 요약만 {{count}}일 동안 보관해요.",
  empty_other: "최근 {{count}}일 동안 {{name}} 봇이 쓴 도구가 없어요.",
  loadFailed: "지금은 {{name}} 봇의 활동을 불러올 수 없어요.",
  error: "실패",
  blocked: "실행 전에 중지됨",
  private: "다른 사람의 대화에서",
  earlier: "이전 기록 보기",
};
