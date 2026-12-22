import type { Translated } from "../../translation";

export const views: Translated = {
  title: "뷰",
  intro:
    "같은 종류의 결과를 늘 같은 모양으로 보여 주려고 봇이 등록한 페이지예요. 답장에는 그때의 수치가 담겨 있어서 나중에 뷰가 바뀌어도 처음 모습 그대로 보여요.",
  rowDetail: "되풀이되는 결과를 봇이 보여 주는 방식",
  count_other: "뷰 {{count}}개",
  empty:
    "아직 뷰가 없어요. 봇에게 캠페인별 광고 성과처럼 어떤 결과를 늘 정해진 방식으로 보여 달라고 하면 여기에 뷰가 등록돼요.",
  loadError: "뷰를 불러오지 못했어요.",
  sample: "샘플 데이터로 보기",
  name: "답장에서 쓰는 이름",
  fields: "읽는 데이터",
  by: "등록: {{name}}",
  changed: "{{when}} 변경됨",
  someone: "다른 멤버",
  remove: "제거",
  removed: "{{view}} 뷰를 제거했어요. 이미 이 뷰로 만든 답장은 그대로 남아요.",
  removeFailed: "뷰를 제거하지 못했어요.",
  recentChanges: "뷰 최근 변경",
  ready: {
    title: "기본 제공 뷰",
    note: "하나를 추가하면 모든 봇이 이 뷰로 결과를 보여 줄 수 있어요.",
    add: "추가",
    added: "{{view}} 뷰를 추가했어요. 이제 모든 봇이 쓸 수 있어요.",
    addFailed: "{{view}} 뷰를 추가하지 못했어요. 다시 시도해 주세요.",
  },
};
