import type { Translated } from "../../translation";

export const transfer: Translated = {
  title: "이전과 인계",
  intro: "이 워크스페이스를 다른 Novogent로 옮기거나 다른 사람에게 넘기세요.",
  settings: {
    title: "워크스페이스 설정",
    explain:
      "운영 정책, 목표와 프로젝트, 봇별 보고 대상과 담당 업무, 예산을 파일 하나에 담아요. 다른 Novogent에서 가져오면 그곳 소유자가 변경한 것으로 적용되고, 변경 기록에서 하나씩 되돌릴 수 있어요. 사람, 직함과 기록은 여기에 남아요.",
    export: "설정 내보내기",
    exporting: "내보내는 중…",
    exportFailed: "설정을 내보내지 못했어요. 다시 시도해 주세요.",
    import: "설정 가져오기",
    importing: "가져오는 중…",
    ownerOnly: "소유자만 설정을 가져올 수 있어요.",
    notSettings: "Novogent 설정 파일이 아니에요.",
    tooLong: "이 파일의 운영 정책이 봇 지침에 넣기에는 너무 길어요.",
    unreachable:
      "지금은 봇 정보를 읽을 수 없어서 아무것도 가져오지 않았어요. 잠시 후 다시 시도해 주세요.",
    importFailed: "설정을 가져오지 못했어요. 다시 시도해 주세요.",
    done: "설정을 가져왔어요.",
    broughtIn: "가져온 항목: {{list}}.",
    nothing: "이 워크스페이스에 이미 같은 설정이 있어요.",
    match:
      "아직 변경된 것은 없어요. 파일에 있는 봇마다 여기에서 서로 다른 봇을 고르세요. ID가 같은 봇에는 파일의 설정이 그대로 적용돼요.",
    choose: "봇 선택",
    notEnough:
      "쓸 수 있는 봇이 부족해요. 봇이 있는 컴퓨터를 연결하거나 빠진 봇 파일을 가져온 다음 설정 파일을 다시 고르세요.",
    cycle: "이렇게 연결하면 보고 체계가 순환해요. 고른 봇과 조직도를 확인하세요.",
    summary: {
      policy: "운영 정책",
      goals_other: "목표 {{count}}개",
      projects_other: "프로젝트 {{count}}개",
      bots_other: "봇 {{count}}개의 보고 대상과 담당 업무",
      budgets_other: "예산 {{count}}개",
    },
  },
  bots: {
    title: "봇",
    explain:
      "봇은 하나씩 파일로 옮겨요. 지침, 메모리, 스킬과 루틴이 함께 담겨요. 키와 로그인 정보는 여기에 남아요.",
    export: "내보내기",
    exportFailed: "{{name}} 봇을 내보내지 못했어요. 다시 시도해 주세요.",
    import: "봇 파일 가져오기",
  },
  owner: {
    title: "소유자",
    you: "내 역할은 이 Novogent의 소유자예요. 사람을 초대하고, 정책과 예산을 변경하고, 봇이 소유자에게 묻는 질문에 답할 수 있어요.",
    member: "소유자는 사람을 초대하고, 정책과 예산을 변경하고, 봇이 소유자에게 묻는 질문에 답해요.",
    unknown: "지금은 소유자 정보를 읽을 수 없어요.",
    nobody: "먼저 다른 사람을 초대하세요. 계정이 있는 사람만 소유자가 될 수 있어요.",
    switch: "{{name}}님을 소유자로 지정",
    last: "소유자가 한 명은 있어야 해요.",
    made: "이제 {{name}}님은 소유자예요.",
    removed: "이제 {{name}}님은 멤버예요.",
    failed: "변경하지 못했어요. 다시 시도해 주세요.",
  },
  webhooks: {
    title: "시크릿을 바꿀 웹훅",
    explain:
      "이제 소유자가 아닌 사람이 이 웹훅의 시크릿을 알고 있어서 지금도 루틴을 시작할 수 있어요. 웹훅을 하나씩 열어 새 시크릿을 만들고, 웹훅을 호출하는 서비스에 붙여넣으세요.",
    unknown: "지금은 어떤 웹훅에 새 시크릿이 필요한지 확인할 수 없어요.",
  },
};
